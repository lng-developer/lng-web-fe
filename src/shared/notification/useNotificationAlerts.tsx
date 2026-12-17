import { useCallback } from 'react'

import { showDesktopNotification } from './desktopNotification'
import { useTitleFlashStore } from './useTitleFlashStore'

export interface AlertNotificationOptions {
  id: string
  title: string
  message: string
  onAction?: () => void
  flashText?: string
}

export function useNotificationAlerts() {
  const setFlashMessage = useTitleFlashStore((s) => s.setFlashMessage)

  const alertImportantNotification = useCallback(
    ({ id, title, message, onAction, flashText }: AlertNotificationOptions) => {
      // In-app notifications stay on the bell icon / chat head bubbles (no floating toast).
      // Only trigger desktop notification + tab title flash when the tab is hidden or unfocused.
      const isTabActive =
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        (typeof document.hasFocus !== 'function' || document.hasFocus())

      if (!isTabActive) {
        showDesktopNotification({
          title,
          body: message,
          tag: `alert-${id}`,
          onClick: onAction,
        })

        if (flashText) {
          setFlashMessage(flashText)
        }
      }
    },
    [setFlashMessage],
  )

  return { alertImportantNotification }
}
