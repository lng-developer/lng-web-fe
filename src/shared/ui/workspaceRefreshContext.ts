import { createContext } from 'react'

export const WorkspaceRefreshContext = createContext<HTMLDivElement | null>(null)
export const WorkspaceRefreshRegistryContext = createContext<(() => () => void) | null>(null)
