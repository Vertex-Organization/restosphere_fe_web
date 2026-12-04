import { managerPath, type ManagerPage } from './managerRouter'

export function managerActionPath(page: ManagerPage, action: string, id?: string) {
  return `${managerPath(page, id)}${id ? '&' : '?'}action=${encodeURIComponent(action)}`
}
