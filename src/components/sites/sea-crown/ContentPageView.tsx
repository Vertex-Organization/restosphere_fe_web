import { Fragment, useEffect, useState } from 'react'
import { ApiError } from '../../../api/client'
import { loadPublicPage, type ContentPage } from '../../../api/storefront/content'
import { contentParagraphs } from './contentBody'
import type { Language } from './siteData'
import './LegalPage.css'

type State =
  | { status: 'loading' }
  | { status: 'ready'; page: ContentPage }
  | { status: 'missing' }
  | { status: 'error' }

/** A published admin content page (admin › Trang nội dung) at /pages/{slug}. */
export default function ContentPageView({ slug, language }: { slug: string; language: Language }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const en = language === 'en'
  useEffect(() => {
    let active = true
    loadPublicPage(slug)
      .then((page) => active && setState({ status: 'ready', page }))
      .catch(
        (reason) =>
          active &&
          setState({
            status: reason instanceof ApiError && reason.status === 404 ? 'missing' : 'error',
          }),
      )
    return () => {
      active = false
    }
  }, [slug])
  useEffect(() => {
    if (state.status === 'ready') document.title = `${state.page.title} | The Sea's Crown`
  }, [state])

  if (state.status === 'missing' || state.status === 'error')
    return (
      <main id="main-content" className="not-found">
        <h1>{state.status === 'missing' ? '404' : en ? 'Error' : 'Lỗi'}</h1>
        <p>
          {state.status === 'missing'
            ? en
              ? 'Page not found'
              : 'Không tìm thấy trang'
            : en
              ? 'Could not load this page. Please try again.'
              : 'Không tải được trang này. Vui lòng thử lại.'}
        </p>
        <a className="sb-pill" href={`/${language}`}>
          {en ? 'Home' : 'Trang chủ'}
        </a>
      </main>
    )
  return (
    <main
      id="main-content"
      className="sb-legal-page"
      lang="vi"
      aria-busy={state.status === 'loading'}
    >
      <div className="sb-legal-content">
        {state.status === 'loading' ? (
          <p role="status">{en ? 'Loading…' : 'Đang tải…'}</p>
        ) : (
          <>
            <h1>{state.page.title}</h1>
            <div className="sb-legal-sections">
              <section>
                {contentParagraphs(state.page.body).map((lines, i) => (
                  <p key={i}>
                    {lines.map((line, j) => (
                      <Fragment key={j}>
                        {j > 0 && <br />}
                        {line}
                      </Fragment>
                    ))}
                  </p>
                ))}
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
