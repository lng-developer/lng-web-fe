import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/portal/chat/api/chatApi', () => ({
  getChatUnreadCount: vi.fn().mockResolvedValue({ unreadCount: 0 }),
  createConversation: vi.fn(),
  listChatConversations: vi.fn(),
  listChatMessages: vi.fn(),
  listChatParticipants: vi.fn(),
  markChatConversationRead: vi.fn(),
  sendChatMessage: vi.fn(),
  syncTeamsChat: vi.fn().mockResolvedValue({ status: 'SYNCED', syncedCount: 0 }),
}))
vi.mock('@/features/portal/chat/realtime/chatSocket', () => ({
  createChatSocket: vi.fn(() => null),
  isSharedChatSocketConnected: vi.fn(() => false),
}))

import {
  getChatUnreadCount,
  createConversation,
  listChatConversations,
  listChatMessages,
  listChatParticipants,
  markChatConversationRead,
} from '@/features/portal/chat/api/chatApi'
import { ChatShell } from '@/features/portal/chat/components/ChatShell'
import { chatConversationOptions } from '@/features/portal/chat/api/chatQueries'
import { createChatSocket } from '@/features/portal/chat/realtime/chatSocket'
import { useChatUnreadCount } from '@/features/portal/chat/realtime/useUnreadSocketSync'

const account = {
  account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
  roles: [],
  permissions: [],
  scopes: [],
  profileSetupRequired: false,
}

function ChatShellWithUnread() {
  const unreadCount = useChatUnreadCount(true, false)
  return <ChatShell account={account} unreadCount={unreadCount} />
}

function renderShell(initialRoute = '/portal/orders') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <QueryClientProvider client={client}>
        <ChatShellWithUnread />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { ...view, client }
}

describe('ChatShell', () => {
  it('includes group conversations in the preview', async () => {
    const page = await listChatConversations()
    vi.mocked(listChatConversations).mockResolvedValue({
      ...page,
      items: [{ ...page.items[0], type: 'TEAM', title: 'Production team' }],
    })
    renderShell()
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    expect(await screen.findByText('Production team')).toBeVisible()
  })
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(markChatConversationRead).mockReset()
    vi.mocked(createChatSocket).mockReturnValue(null)
    vi.mocked(getChatUnreadCount).mockResolvedValue({ unreadCount: 0 })
    vi.mocked(listChatConversations).mockResolvedValue({
      items: [
        {
          id: 'conversation-1',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-2'],
          lastMessageAt: '2026-08-11T01:00:00.000Z',
          lastMessagePreview: 'Hello',
          lastMessageSenderAccountId: null,
          unreadCount: 0,
          hasUnreadFromOthers: false,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T00:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 8, total: 1 },
    })
    vi.mocked(listChatMessages).mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 25, total: 0 },
    })
    vi.mocked(listChatParticipants).mockResolvedValue({
      items: [{ id: 'account-2', email: 'designer@lng.co', status: 'active', presence: 'ONLINE' }],
    })
  })

  it('loads conversations and participants only when the preview opens', async () => {
    renderShell()
    await waitFor(() => expect(getChatUnreadCount).toHaveBeenCalledTimes(1))
    expect(listChatConversations).not.toHaveBeenCalled()
    expect(listChatParticipants).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    await waitFor(() => expect(listChatConversations).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(listChatParticipants).toHaveBeenCalledTimes(1))
  })

  it('refreshes open conversations on reconnect and skips a closed preview', async () => {
    const handlers: Record<string, () => void> = {}
    vi.mocked(createChatSocket).mockReturnValue({
      disconnect: vi.fn(),
      emit: vi.fn(),
      on: vi.fn((event, handler) => {
        handlers[event] = handler
      }),
    } as never)
    renderShell()
    await act(async () => handlers.connect())
    expect(listChatConversations).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    await waitFor(() => expect(listChatConversations).toHaveBeenCalledTimes(1))
    await act(async () => {
      handlers.disconnect()
      handlers.connect()
    })
    await waitFor(() => expect(listChatConversations).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    await act(async () => {
      handlers.disconnect()
      handlers.connect()
    })
    expect(listChatConversations).toHaveBeenCalledTimes(2)
  })

  it('shows the floating chat popup trigger when another account sends a realtime message', async () => {
    const handlers: Record<string, (payload: never) => void> = {}
    vi.mocked(createChatSocket).mockReturnValue({
      disconnect: vi.fn(),
      emit: vi.fn(),
      on: vi.fn((event, handler) => {
        handlers[event] = handler
      }),
    } as never)
    const page = await listChatConversations()
    vi.mocked(listChatConversations)
      .mockClear()
      .mockResolvedValue({
        ...page,
        items: [{ ...page.items[0], hasUnreadFromOthers: true, unreadCount: 1 }],
      })
    renderShell()
    const trigger = screen.getByRole('button', { name: 'Chat' })
    fireEvent.click(trigger)
    expect(await screen.findByText('designer@lng.co')).toBeVisible()
    fireEvent.mouseDown(document.body)
    await waitFor(() => expect(screen.queryByText('designer@lng.co')).not.toBeInTheDocument())

    await waitFor(() => expect(getChatUnreadCount).toHaveBeenCalledTimes(1))
    expect(screen.getAllByRole('button', { name: 'Chat' })).toHaveLength(1)
    vi.mocked(getChatUnreadCount).mockResolvedValue({ unreadCount: 1 })
    act(() => {
      handlers['message.created']({
        conversation: {
          id: 'conversation-1',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-2'],
          lastMessageAt: '2026-08-11T01:00:00.000Z',
          lastMessagePreview: 'hello',
          lastMessageSenderAccountId: 'account-2',
          unreadCount: 0,
          hasUnreadFromOthers: false,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
        },
        message: {
          id: 'message-1',
          conversationId: 'conversation-1',
          senderAccountId: 'account-2',
          body: 'hello',
          assetIds: ['asset-1'],
          assets: [
            {
              id: 'asset-1',
              originalFilename: 'chat-preview.gif',
              mimeType: 'image/gif',
              size: 34,
              downloadUrl:
                'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
            },
          ],
          mentions: [],
          replyToMessageId: null,
          editedAt: null,
          deletedAt: null,
          createdAt: '2026-08-11T01:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
        },
      } as never)
    })

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Chat' })).toHaveLength(2))
    expect(listChatConversations).toHaveBeenCalledTimes(1)
    // Facebook Messenger Chat Heads style: no in-app AntD notification toast card is shown.
    expect(screen.queryByRole('button', { name: /New message from/ })).not.toBeInTheDocument()
    expect(document.querySelector('.ant-notification-bottomRight')).toBeNull()

    const bubble = screen.getAllByRole('button', { name: 'Chat' })[1].parentElement!
    fireEvent.mouseEnter(bubble)
    fireEvent.click(within(bubble).getByRole('button', { name: 'Close' }))

    expect(screen.getAllByRole('button', { name: 'Chat' })).toHaveLength(1)
    expect(await screen.findByTitle('1')).toBeInTheDocument()
    expect(markChatConversationRead).not.toHaveBeenCalled()

    // Another realtime message re-surfaces the chat head bubble; clicking opens QuickChatBox.
    act(() => {
      handlers['message.created']({
        conversation: {
          id: 'conversation-1',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-2'],
          lastMessageAt: '2026-08-11T01:05:00.000Z',
          lastMessagePreview: 'follow-up',
          lastMessageSenderAccountId: 'account-2',
          unreadCount: 2,
          hasUnreadFromOthers: true,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T01:05:00.000Z',
        },
        message: {
          id: 'message-2',
          conversationId: 'conversation-1',
          senderAccountId: 'account-2',
          body: 'follow-up',
          assetIds: [],
          assets: [],
          mentions: [],
          replyToMessageId: null,
          editedAt: null,
          deletedAt: null,
          createdAt: '2026-08-11T01:05:00.000Z',
          updatedAt: '2026-08-11T01:05:00.000Z',
        },
      } as never)
    })

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Chat' })).toHaveLength(2))
    fireEvent.click(screen.getAllByRole('button', { name: 'Chat' })[1])
    expect(await screen.findByRole('button', { name: 'Minimize' })).toBeVisible()
    await waitFor(() => expect(markChatConversationRead).toHaveBeenCalledWith('conversation-1'))
  })

  it('stacks multiple unread chat head bubbles like Facebook Messenger without in-app toast', async () => {
    const handlers: Record<string, (payload: never) => void> = {}
    vi.mocked(createChatSocket).mockReturnValue({
      disconnect: vi.fn(),
      emit: vi.fn(),
      on: vi.fn((event, handler) => {
        handlers[event] = handler
      }),
    } as never)

    renderShell()

    act(() => {
      handlers['message.created']({
        conversation: {
          id: 'conversation-1',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-2'],
          lastMessageAt: '2026-08-11T01:00:00.000Z',
          lastMessagePreview: 'first',
          lastMessageSenderAccountId: 'account-2',
          unreadCount: 1,
          hasUnreadFromOthers: true,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
        },
        message: {
          id: 'msg-a',
          conversationId: 'conversation-1',
          senderAccountId: 'account-2',
          body: 'first',
          assetIds: [],
          assets: [],
          mentions: [],
          replyToMessageId: null,
          editedAt: null,
          deletedAt: null,
          createdAt: '2026-08-11T01:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
        },
      } as never)
      handlers['message.created']({
        conversation: {
          id: 'conversation-2',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-3'],
          lastMessageAt: '2026-08-11T01:02:00.000Z',
          lastMessagePreview: 'second',
          lastMessageSenderAccountId: 'account-3',
          unreadCount: 1,
          hasUnreadFromOthers: true,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T01:02:00.000Z',
        },
        message: {
          id: 'msg-b',
          conversationId: 'conversation-2',
          senderAccountId: 'account-3',
          body: 'second',
          assetIds: [],
          assets: [],
          mentions: [],
          replyToMessageId: null,
          editedAt: null,
          deletedAt: null,
          createdAt: '2026-08-11T01:02:00.000Z',
          updatedAt: '2026-08-11T01:02:00.000Z',
        },
      } as never)
    })

    // 1 header chat button + 2 stacked floating chat head bubbles
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Chat' })).toHaveLength(3))
    expect(screen.queryByRole('button', { name: /New message from/ })).not.toBeInTheDocument()
  })

  it('uses the total unread count even when previews have no unread messages', async () => {
    vi.mocked(getChatUnreadCount).mockResolvedValue({ unreadCount: 24 })
    renderShell()
    expect(await screen.findByTitle('24')).toBeInTheDocument()
  })

  it('closes preview popup when clicking outside', async () => {
    renderShell()

    const chat = () => screen.getByRole('button', { name: 'Chat' })
    expect(chat()).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(chat())
    expect(await screen.findByText('designer@lng.co')).toBeVisible()
    expect(chat()).toHaveAttribute('aria-expanded', 'true')

    fireEvent.mouseDown(document.body)
    await waitFor(() => {
      expect(screen.queryByText('designer@lng.co')).not.toBeInTheDocument()
    })
    expect(chat()).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens quick chat window, allows minimizing, expanding, and closing it', async () => {
    renderShell()

    fireEvent.click(screen.getByRole('button', { name: /chat/i }))
    const item = await screen.findByText('designer@lng.co')
    fireEvent.click(item)

    const windowRegion = await screen.findByRole('region', { name: 'designer@lng.co' })
    expect(windowRegion).toBeInTheDocument()

    const withinWindow = within(windowRegion)
    expect(withinWindow.getByRole('textbox')).toHaveFocus()
    const minimizeBtn = withinWindow.getByRole('button', { name: /minimize/i })
    fireEvent.click(minimizeBtn)

    const chatButtons = screen.getAllByRole('button', { name: /chat/i })
    expect(chatButtons.length).toBeGreaterThan(1)
    const bubbleBtn = chatButtons[chatButtons.length - 1]
    fireEvent.click(bubbleBtn)

    expect(await screen.findByRole('region', { name: 'designer@lng.co' })).toBeVisible()
    expect(withinWindow.getByRole('textbox')).toHaveFocus()

    const closeBtn = withinWindow.getByRole('button', { name: 'Close' })
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'designer@lng.co' })).not.toBeInTheDocument()
    })
  })

  it('does not repeat read requests when the server still reports the same unread message', async () => {
    const page = await listChatConversations()
    const unread = { ...page.items[0], unreadCount: 1, hasUnreadFromOthers: true }
    vi.mocked(listChatConversations)
      .mockClear()
      .mockResolvedValue({ ...page, items: [unread] })
    vi.mocked(markChatConversationRead)
      .mockResolvedValueOnce({
        accountId: 'account-1',
        conversationId: unread.id,
        lastReadAt: unread.updatedAt,
      })
      .mockImplementationOnce(() => new Promise(() => {}))
    const { client } = renderShell()
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    fireEvent.click(await screen.findByText('designer@lng.co'))
    const key = chatConversationOptions().queryKey
    await waitFor(() => expect(client.getQueryData(key)?.items[0].unreadCount).toBe(1))
    await act(async () => {
      await client.refetchQueries({ queryKey: key })
    })
    expect(markChatConversationRead).toHaveBeenCalledTimes(1)
    act(() => {
      client.setQueryData(key, {
        ...page,
        items: [{ ...unread, lastMessageAt: '2026-08-11T01:01:00.000Z' }],
      })
    })
    await waitFor(() => expect(markChatConversationRead).toHaveBeenCalledTimes(2))
  })

  it('focuses a conversation selected again without clearing its draft', async () => {
    renderShell()
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    fireEvent.click(await screen.findByText('designer@lng.co'))
    const input = await screen.findByRole('textbox')
    fireEvent.change(input, { target: { value: 'In progress' } })
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    screen.getByPlaceholderText('Search Messenger').focus()
    fireEvent.click(await screen.findByText('Hello'))
    expect(input).toHaveFocus()
    expect(input).toHaveValue('In progress')
  })

  it('opens multiple quick chat windows simultaneously', async () => {
    vi.mocked(listChatConversations).mockResolvedValue({
      items: [
        {
          id: 'conversation-1',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-2'],
          lastMessageAt: '2026-08-11T01:00:00.000Z',
          lastMessagePreview: 'Hello',
          lastMessageSenderAccountId: null,
          unreadCount: 0,
          hasUnreadFromOthers: false,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T00:00:00.000Z',
        },
        {
          id: 'conversation-2',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-3'],
          lastMessageAt: '2026-08-11T01:00:00.000Z',
          lastMessagePreview: 'Hello',
          lastMessageSenderAccountId: null,
          unreadCount: 0,
          hasUnreadFromOthers: false,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T00:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 8, total: 2 },
    })
    vi.mocked(listChatParticipants).mockResolvedValue({
      items: [
        { id: 'account-2', email: 'designer@lng.co', status: 'active', presence: 'ONLINE' },
        { id: 'account-3', email: 'operator@lng.co', status: 'active', presence: 'ONLINE' },
      ],
    })

    renderShell()

    fireEvent.click(screen.getByRole('button', { name: /chat/i }))
    const item1 = await screen.findByText('designer@lng.co')
    fireEvent.click(item1)

    expect(await screen.findByRole('region', { name: 'designer@lng.co' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /chat/i }))
    const item2 = await screen.findByText('operator@lng.co')
    fireEvent.click(item2)

    expect(await screen.findByRole('region', { name: 'operator@lng.co' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'designer@lng.co' })).toBeInTheDocument()
    const draftInput = within(screen.getByRole('region', { name: 'operator@lng.co' })).getByRole(
      'textbox',
    )
    fireEvent.change(draftInput, { target: { value: 'Still typing' } })
    fireEvent.click(
      within(screen.getByRole('region', { name: 'designer@lng.co' })).getByRole('button', {
        name: 'Close',
      }),
    )
    expect(screen.getByRole('textbox')).toHaveValue('Still typing')
  })

  it('clears unread badge count when unread conversation is viewed', async () => {
    vi.mocked(getChatUnreadCount).mockResolvedValue({ unreadCount: 3 })
    vi.mocked(listChatConversations).mockResolvedValue({
      items: [
        {
          id: 'conversation-1',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-2'],
          lastMessageAt: '2026-08-11T01:00:00.000Z',
          lastMessagePreview: 'new message',
          lastMessageSenderAccountId: 'account-2',
          unreadCount: 3,
          hasUnreadFromOthers: true,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 8, total: 1 },
    })

    renderShell()

    await waitFor(() => expect(screen.getAllByRole('button', { name: /chat/i })).toHaveLength(2))
    expect(listChatConversations).not.toHaveBeenCalled()
    const chatButtons = screen.getAllByRole('button', { name: /chat/i })
    const bubbleBtn = chatButtons[1]
    fireEvent.click(bubbleBtn)

    expect(await screen.findByRole('region', { name: 'designer@lng.co' })).toBeInTheDocument()
    expect(markChatConversationRead).toHaveBeenCalledWith('conversation-1')
  })

  it('searches conversations and contacts with accent-insensitivity in preview popover', async () => {
    vi.mocked(listChatConversations).mockResolvedValue({
      items: [
        {
          id: 'conversation-1',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1', 'account-2'],
          lastMessageAt: '2026-08-11T01:00:00.000Z',
          lastMessagePreview: 'Báo cáo doanh thu hôm nay',
          lastMessageSenderAccountId: 'account-2',
          unreadCount: 0,
          hasUnreadFromOthers: false,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 8, total: 1 },
    })
    vi.mocked(listChatParticipants).mockResolvedValue({
      items: [
        {
          id: 'account-2',
          email: 'tuan@lng.co',
          displayName: 'Nguyễn Văn Tuấn',
          status: 'active',
          presence: 'ONLINE',
        },
        {
          id: 'account-3',
          email: 'hung@lng.co',
          displayName: 'Lê Văn Hùng',
          status: 'active',
          presence: 'ONLINE',
        },
      ],
    })
    vi.mocked(createConversation).mockResolvedValue({
      id: 'conversation-new',
      type: 'DIRECT',
      title: null,
      shopId: null,
      relatedResource: null,
      participantAccountIds: ['account-1', 'account-3'],
      lastMessageAt: null,
      lastMessagePreview: null,
      lastMessageSenderAccountId: null,
      unreadCount: 0,
      hasUnreadFromOthers: false,
      createdAt: '2026-08-11T02:00:00.000Z',
      updatedAt: '2026-08-11T02:00:00.000Z',
    })

    renderShell()

    fireEvent.click(screen.getByRole('button', { name: /^(chat|shell\.navigation\.chat)$/i }))

    // Initially shows existing conversation with Nguyễn Văn Tuấn
    expect(await screen.findByText('Nguyễn Văn Tuấn')).toBeVisible()

    const searchInput = screen.getByPlaceholderText('Search Messenger')
    expect(searchInput).not.toHaveAttribute('readonly')

    // 1. Search for "hung" (unaccented for "Hùng") -> finds other contact "Lê Văn Hùng"
    fireEvent.change(searchInput, { target: { value: 'hung' } })
    expect(screen.queryByText('Nguyễn Văn Tuấn')).not.toBeInTheDocument()
    const hungItem = await screen.findByText('Lê Văn Hùng')
    expect(hungItem).toBeVisible()

    // Clicking contact starts direct chat and opens window
    fireEvent.click(hungItem)
    await waitFor(() =>
      expect(createConversation).toHaveBeenCalledWith({
        type: 'DIRECT',
        title: null,
        participantAccountIds: ['account-3'],
      }),
    )

    // Open popover again and search for message content with tone removal ("doanh thu")
    fireEvent.click(screen.getByRole('button', { name: /^(chat|shell\.navigation\.chat)$/i }))
    const searchInput2 = screen.getByPlaceholderText('Search Messenger')
    fireEvent.change(searchInput2, { target: { value: 'doanh thu' } })
    expect(await screen.findByText('Nguyễn Văn Tuấn')).toBeVisible()

    // Search for non-existent text
    fireEvent.change(searchInput2, { target: { value: 'khongcoaihet' } })
    expect(screen.queryByText('Nguyễn Văn Tuấn')).not.toBeInTheDocument()
    expect(await screen.findByText(/no results found/i)).toBeInTheDocument()
  })

  it('allows opening quick chat and minimizing into bubbles even on /portal/chat workspace route', async () => {
    renderShell('/portal/chat')

    fireEvent.click(screen.getByRole('button', { name: /^(chat|shell\.navigation\.chat)$/i }))
    const item = await screen.findByText('designer@lng.co')
    fireEvent.click(item)

    // Opens QuickChatBox on /portal/chat
    const windowRegion = await screen.findByRole('region', { name: 'designer@lng.co' })
    expect(windowRegion).toBeInTheDocument()

    // Can minimize to bubble
    const withinWindow = within(windowRegion)
    const minimizeBtn = withinWindow.getByRole('button', { name: /minimize/i })
    fireEvent.click(minimizeBtn)

    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'designer@lng.co' })).not.toBeInTheDocument()
    })

    // Bubble button is present and clicking it expands window back
    const chatButtons = screen.getAllByRole('button', { name: /^(chat|shell\.navigation\.chat)$/i })
    expect(chatButtons.length).toBeGreaterThan(1)
    const bubbleBtn = chatButtons[chatButtons.length - 1]
    fireEvent.click(bubbleBtn)

    expect(await screen.findByRole('region', { name: 'designer@lng.co' })).toBeInTheDocument()
  })
})
