interface ReadTracked {
  readBy: string[]
}

export function isNotificationUnread(notification: ReadTracked, userId: string) {
  return !notification.readBy.includes(userId)
}

export function countUnread(notifications: ReadTracked[], userId: string) {
  return notifications.filter((n) => isNotificationUnread(n, userId)).length
}

export function markNotificationsRead<T extends ReadTracked & { id: string }>(
  notifications: T[],
  userId: string,
  ids?: string[],
): T[] {
  return notifications.map((n) =>
    (!ids || ids.includes(n.id)) && isNotificationUnread(n, userId)
      ? { ...n, readBy: [...n.readBy, userId] }
      : n,
  )
}
