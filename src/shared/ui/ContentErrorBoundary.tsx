import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ServerFailure } from './FeedbackState'

function ContentFailure({
  title,
  description,
  retry,
}: {
  title?: string
  description?: string
  retry: () => void
}) {
  const { t } = useTranslation()
  return (
    <ServerFailure
      title={title ?? t('feedbackStates.contentTitle')}
      description={description ?? t('feedbackStates.contentHint')}
      retry={retry}
    />
  )
}

export interface ContentErrorBoundaryProps {
  children: ReactNode
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode)
  title?: string
  description?: string
  onCatch?: (error: Error, errorInfo: ErrorInfo) => void
}

interface ContentErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

export class ContentErrorBoundary extends Component<
  ContentErrorBoundaryProps,
  ContentErrorBoundaryState
> {
  constructor(props: ContentErrorBoundaryProps) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
    }
  }

  static getDerivedStateFromError(error: Error): ContentErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.props.onCatch?.(error, errorInfo)
    if (import.meta.env.DEV) {
      console.error('[ContentErrorBoundary] Uncaught error:', error, errorInfo)
    }
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null })
  }

  render(): ReactNode {
    const { hasError, error } = this.state
    const { children, fallback, title, description } = this.props

    if (hasError) {
      if (typeof fallback === 'function') {
        return fallback(error ?? new Error('Unknown error'), this.handleReset)
      }

      if (fallback) {
        return fallback
      }

      return <ContentFailure title={title} description={description} retry={this.handleReset} />
    }

    return children
  }
}
