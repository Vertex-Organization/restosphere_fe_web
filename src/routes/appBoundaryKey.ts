// The guest site routes itself with pushState (PageTransition) and the root URL
// store only hears popstate, so the root can see a site path late. Keying the
// root boundary by the site path would then remount the whole site on the next
// hash link and drop page state such as the preorder cart. The site gets one
// stable key; staff workspaces still reset per path.
export const SITE_BOUNDARY_KEY = 'site'

export function appBoundaryKey(path: string, isWorkspacePath: boolean) {
  return isWorkspacePath ? path : SITE_BOUNDARY_KEY
}
