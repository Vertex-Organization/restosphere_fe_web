import { apiRequest } from '../client'
import { createRemoteStore } from './store'
import type { PublicRestaurant } from './restaurantView'

export type { PublicRestaurant } from './restaurantView'

/** Restaurant profile for the guest site (admin › Thông tin nhà hàng); null until it loads or when it fails. */
const store = createRemoteStore<PublicRestaurant | null>(null, () =>
  apiRequest<PublicRestaurant>('/storefront/restaurant'),
)
export const usePublicRestaurant = store.use
