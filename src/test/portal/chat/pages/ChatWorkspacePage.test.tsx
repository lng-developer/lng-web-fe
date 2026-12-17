import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/portal/chat/api/chatApi', () => ({
  createConversation: vi.fn(),
  listChatConversations: vi.fn(),
  listChatMessages: vi.fn(),
  listChatParticipants: vi.fn(),
  sendChatMessage: vi.fn(),
  markChatConversationRead: vi.fn().mockResolvedValue({}),
  syncTeamsChat: vi.fn().mockResolvedValue({ status: 'SYNCED', syncedCount: 0 }),
}))
vi.mock('@/features/integration/teams/api/teamsOAuthApi', () => ({
  getTeamsOAuthStatus: vi
    .fn()
    .mockResolvedValue({ enabled: true, userLinked: false, grantStatus: 'NOT_CONNECTED' }),
  startTeamsOAuth: vi.fn(),
}))
vi.mock('@/features/portal/media/api/mediaApi', () => ({ uploadMediaAsset: vi.fn() }))
vi.mock('@/features/portal/chat/realtime/chatSocket', () => ({
  createChatSocket: vi.fn(() => null),
  isSharedChatSocketConnected: vi.fn(() => false),
}))
vi.mock('@/shared/media', () => ({
  useAuthenticatedMediaUrl: (url: string | null) => ({ url, loading: false, error: null }),
  AuthenticatedMediaImage: ({ alt, downloadUrl }: { alt: string; downloadUrl?: string | null }) => (
    <img alt={alt} src={downloadUrl || ''} />
  ),
}))

import {
  markChatConversationRead,
  createConversation,
  listChatConversations,
  listChatMessages,
  listChatParticipants,
  sendChatMessage,
} from '@/features/portal/chat/api/chatApi'
import { getTeamsOAuthStatus } from '@/features/integration/teams/api/teamsOAuthApi'
import attachmentStyles from '@/features/portal/chat/components/ChatAttachments.module.scss'
import { ChatWorkspacePage } from '@/features/portal/chat/pages/ChatWorkspacePage'
import { uploadMediaAsset } from '@/features/portal/media/api/mediaApi'
import { createChatSocket } from '@/features/portal/chat/realtime/chatSocket'
import { setAccount } from '@/shared/auth/session'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ChatWorkspacePage />
    </QueryClientProvider>,
  )
}

async function setRecentParticipants() {
  const page = await listChatConversations()
  vi.mocked(listChatConversations).mockResolvedValue({
    ...page,
    items: ['account-2', 'account-3'].map((id) => ({
      ...page.items[0],
      id: `conversation-${id}`,
      participantAccountIds: [id],
    })),
  })
}

describe('ChatWorkspacePage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    setAccount({ id: 'account-1', email: 'staff@lngwork.co' })
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    vi.mocked(createChatSocket).mockReturnValue(null)
    vi.mocked(getTeamsOAuthStatus).mockResolvedValue({
      enabled: true,
      userLinked: false,
      grantStatus: 'NOT_CONNECTED',
    })
    vi.mocked(listChatConversations).mockResolvedValue({
      items: [
        {
          id: 'conversation-1',
          type: 'DIRECT',
          title: 'Design handoff',
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['account-1'],
          lastMessageAt: '2026-08-11T01:00:00.000Z',
          lastMessagePreview: 'Latest note',
          lastMessageSenderAccountId: 'account-2',
          unreadCount: 1,
          hasUnreadFromOthers: true,
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 20, total: 1 },
    })
    vi.mocked(listChatMessages).mockResolvedValue({
      items: [
        {
          id: 'message-1',
          conversationId: 'conversation-1',
          senderAccountId: 'account-2',
          body: 'Please check this file',
          assetIds: ['asset-1'],
          assets: [
            {
              id: 'asset-1',
              originalFilename: 'proof.png',
              mimeType: 'image/png',
              size: 1234,
              downloadUrl: '/api/media/assets/asset-1/download',
            },
          ],
          mentions: [],
          replyToMessageId: null,
          editedAt: null,
          deletedAt: null,
          createdAt: '2026-08-11T01:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 50, total: 1 },
    })
    vi.mocked(listChatParticipants).mockResolvedValue({
      items: [{ id: 'account-2', email: 'designer@lng.co', status: 'active', presence: 'ONLINE' }],
    })
    vi.mocked(createConversation).mockResolvedValue({
      id: 'conversation-2',
      type: 'DIRECT',
      title: 'Support',
      shopId: null,
      relatedResource: null,
      participantAccountIds: ['account-1', 'account-2'],
      lastMessageAt: null,
      lastMessagePreview: null,
      lastMessageSenderAccountId: null,
      unreadCount: 0,
      hasUnreadFromOthers: false,
      createdAt: '2026-08-11T01:02:00.000Z',
      updatedAt: '2026-08-11T01:02:00.000Z',
    })
    vi.mocked(sendChatMessage).mockResolvedValue({
      id: 'message-2',
      conversationId: 'conversation-1',
      senderAccountId: 'account-1',
      body: 'Done',
      assetIds: [],
      mentions: [],
      replyToMessageId: null,
      editedAt: null,
      deletedAt: null,
      createdAt: '2026-08-11T01:01:00.000Z',
      updatedAt: '2026-08-11T01:01:00.000Z',
    })
  })

  it('focuses the original reply message already on screen', async () => {
    const page = await listChatMessages('conversation-1')
    const original = page.items[0]
    vi.mocked(listChatMessages).mockResolvedValue({
      ...page,
      items: [
        original,
        {
          ...original,
          id: 'reply',
          body: 'Reply text',
          assetIds: [],
          assets: [],
          replyToMessageId: original.id,
          replyToMessage: {
            id: original.id,
            body: original.body,
            senderAccountId: original.senderAccountId,
            attachmentCount: 1,
          },
        },
      ],
    })

    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Go to original message' }))

    const originalText = screen.getByText(original.body, {
      selector: '[data-chat-message-id="message-1"] *',
    })
    expect(originalText.closest('[data-chat-message-id]')).toHaveFocus()
  })

  it('renders an image-only message without a bubble or filename', async () => {
    const page = await listChatMessages('conversation-1')
    vi.mocked(listChatMessages).mockResolvedValue({
      ...page,
      items: page.items.map((item) => ({ ...item, body: '', senderAccountId: 'account-1' })),
    })

    renderPage()

    const image = await screen.findByRole('img', { name: /proof\.png|Image attachment/ })
    expect(screen.queryByText('proof.png')).not.toBeInTheDocument()
    expect(image.closest(`.${attachmentStyles.imageOnly}`)).not.toBeNull()
  })

  it('renders conversations, messages, and sends a message from the composer', async () => {
    renderPage()

    expect((await screen.findAllByText('Design handoff'))[0]).toBeVisible()
    expect(await screen.findByText('Please check this file')).toBeVisible()
    await waitFor(() =>
      expect(markChatConversationRead).toHaveBeenCalledWith('conversation-1', expect.any(Object)),
    )
    expect(screen.getByRole('img', { name: 'Image attachment' })).toHaveAttribute(
      'src',
      '/api/media/assets/asset-1/download',
    )
    fireEvent.change(screen.getByPlaceholderText('Write a message'), {
      target: { value: 'Done' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() =>
      expect(sendChatMessage).toHaveBeenCalledWith('conversation-1', {
        body: 'Done',
        assetIds: [],
      }),
    )
  })

  it('queues clipboard and dropped images in the workspace and retries without duplicate uploads', async () => {
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:preview'
        static revokeObjectURL = vi.fn()
      },
    )
    try {
      const first = new File(['a'], 'capture.png', { type: 'image/png' })
      const second = new File(['b'], 'second.jpg', { type: 'image/jpeg' })
      vi.mocked(uploadMediaAsset).mockImplementation(
        async (file) => ({ id: file.name }) as Awaited<ReturnType<typeof uploadMediaAsset>>,
      )
      vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('Unavailable'))
      renderPage()
      await screen.findByText('Please check this file')
      const input = screen.getByRole('textbox', { name: 'Message' })
      fireEvent.paste(input, {
        clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => first }] },
      })
      fireEvent.drop(screen.getByRole('main'), { dataTransfer: { files: [second] } })
      expect(screen.getByRole('img', { name: 'capture.png' })).toBeVisible()
      expect(screen.getByRole('img', { name: 'second.jpg' })).toBeVisible()
      expect(uploadMediaAsset).not.toHaveBeenCalled()
      fireEvent.keyDown(input, { key: 'Enter' })
      expect(await screen.findByRole('alert')).toHaveTextContent('Unable to send')
      expect(screen.getByRole('img', { name: 'capture.png' })).toBeVisible()
      fireEvent.click(screen.getByRole('button', { name: 'Send' }))
      await waitFor(() =>
        expect(screen.queryByRole('img', { name: 'capture.png' })).not.toBeInTheDocument(),
      )
      expect(uploadMediaAsset).toHaveBeenCalledTimes(2)
      expect(sendChatMessage).toHaveBeenLastCalledWith('conversation-1', {
        body: '',
        assetIds: ['capture.png', 'second.jpg'],
      })
      expect(input).toHaveFocus()
    } finally {
      cleanup()
      vi.unstubAllGlobals()
    }
  })

  it('keeps images and text with the original conversation when switching recipients', async () => {
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:preview'
        static revokeObjectURL = vi.fn()
      },
    )
    try {
      const page = await listChatConversations()
      vi.mocked(listChatConversations).mockResolvedValue({
        ...page,
        items: [page.items[0], { ...page.items[0], id: 'c2', title: 'Other contact' }],
      })
      renderPage()
      await screen.findByText('Please check this file')
      const input = screen.getByRole('textbox', { name: 'Message' })
      fireEvent.change(input, { target: { value: 'Private draft' } })
      fireEvent.paste(input, {
        clipboardData: { files: [new File(['a'], 'private.png', { type: 'image/png' })] },
      })
      fireEvent.click(screen.getByText('Other contact'))
      expect(screen.queryByRole('img', { name: 'private.png' })).toBeNull()
      expect(input).toHaveValue('')
      fireEvent.click(screen.getByText('Design handoff'))
      expect(screen.getByRole('img', { name: 'private.png' })).toBeVisible()
      expect(input).toHaveValue('Private draft')
    } finally {
      cleanup()
      vi.unstubAllGlobals()
    }
  })

  it('keeps a failed reply draft and sends the selected target on retry', async () => {
    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('Unavailable'))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Reply' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), {
      target: { value: 'Done' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to send')
    expect(screen.getByRole('button', { name: 'Cancel reply' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('Done')
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Cancel reply' })).not.toBeInTheDocument(),
    )
    expect(sendChatMessage).toHaveBeenLastCalledWith('conversation-1', {
      body: 'Done',
      assetIds: [],
      replyToMessageId: 'message-1',
    })
  })

  it('uses HTTP for a disconnected socket without queueing a second message', async () => {
    const emit = vi.fn()
    vi.mocked(createChatSocket).mockReturnValue({
      connected: false,
      disconnect: vi.fn(),
      emit,
      on: vi.fn(),
    } as never)
    renderPage()
    fireEvent.change(await screen.findByPlaceholderText('Write a message'), {
      target: { value: 'Offline socket' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    expect(emit.mock.calls.some(([event]) => event === 'message.send')).toBe(false)
  })

  it('sends composer messages through the realtime socket when connected', async () => {
    const emit = vi.fn((event, payload, ack) => {
      if (event === 'message.send') {
        ack({
          ok: true,
          message: {
            id: 'message-2',
            conversationId: payload.conversationId,
            senderAccountId: 'account-1',
            body: payload.body,
            assetIds: payload.assetIds,
            mentions: [],
            replyToMessageId: null,
            editedAt: null,
            deletedAt: null,
            createdAt: '2026-08-11T01:01:00.000Z',
            updatedAt: '2026-08-11T01:01:00.000Z',
          },
        })
      }
    })
    vi.mocked(createChatSocket).mockReturnValue({
      connected: true,
      disconnect: vi.fn(),
      emit,
      on: vi.fn(),
    } as never)
    renderPage()

    fireEvent.change(await screen.findByPlaceholderText('Write a message'), {
      target: { value: 'Done' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() =>
      expect(emit).toHaveBeenCalledWith(
        'message.send',
        { conversationId: 'conversation-1', body: 'Done', assetIds: [] },
        expect.any(Function),
      ),
    )
    expect(sendChatMessage).not.toHaveBeenCalled()
  })

  it('creates a direct conversation by clicking a person', async () => {
    renderPage()
    expect(screen.queryByRole('button', { name: /designer@lng.co/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'New message' }))
    fireEvent.change(screen.getByPlaceholderText('Search company by name or email'), {
      target: { value: 'designer' },
    })
    fireEvent.click(await screen.findByRole('button', { name: /designer@lng.co/i }))

    await waitFor(() =>
      expect(createConversation).toHaveBeenCalledWith({
        type: 'DIRECT',
        title: null,
        participantAccountIds: ['account-2'],
      }),
    )
    expect(listChatParticipants).toHaveBeenCalledWith(
      { search: 'designer', limit: 100 },
      expect.any(AbortSignal),
    )
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /designer@lng.co/i })).not.toBeInTheDocument(),
    )
  })

  it('does not display group creation while group chat is hidden', async () => {
    renderPage()

    expect(screen.queryByRole('button', { name: 'New group' })).not.toBeInTheDocument()
  })

  it('shows Teams connection from the signed-in user OAuth status', async () => {
    const page = await listChatConversations()
    vi.mocked(listChatConversations).mockResolvedValue({
      ...page,
      items: [{ ...page.items[0], participantAccountIds: ['account-1', 'account-2'] }],
    })
    vi.mocked(listChatParticipants).mockResolvedValue({
      items: [
        { id: 'account-2', email: 'designer@lngwork.co', status: 'active', presence: 'ONLINE' },
      ],
    })
    vi.mocked(getTeamsOAuthStatus).mockResolvedValue({
      enabled: true,
      userLinked: true,
      grantStatus: 'CONNECTED',
    })
    renderPage()

    expect(await screen.findByText('Teams Connected')).toBeVisible()
  })

  it('hides empty conversations and people without any messages', async () => {
    const page = await listChatConversations()
    vi.mocked(listChatConversations).mockResolvedValue({
      ...page,
      items: [
        {
          ...page.items[0],
          participantAccountIds: ['account-2'],
          lastMessageAt: null,
          lastMessagePreview: null,
        },
      ],
    })
    renderPage()
    await screen.findByText('No messages yet')
    expect(screen.queryByRole('button', { name: /designer@lng.co/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New message' })).toBeVisible()
  })

  it('filters the chat sidebar by search text', async () => {
    await setRecentParticipants()
    vi.mocked(listChatParticipants).mockResolvedValue({
      items: [
        { id: 'account-2', email: 'designer@lng.co', status: 'active', presence: 'ONLINE' },
        { id: 'account-3', email: 'qc@lng.co', status: 'active', presence: 'OFFLINE' },
      ],
    })
    renderPage()

    fireEvent.change(await screen.findByPlaceholderText('Search Messenger'), {
      target: { value: 'qc' },
    })

    expect(screen.queryByRole('button', { name: /designer@lng.co/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /qc@lng.co/i })).toBeVisible()
  })

  it('filters participants accent-insensitively and by employee code', async () => {
    await setRecentParticipants()
    vi.mocked(listChatParticipants).mockResolvedValue({
      items: [
        {
          id: 'account-2',
          email: 'tung@lng.co',
          displayName: 'Tạ Khánh Tùng',
          employeeCode: 'LNG001',
          status: 'active',
          presence: 'ONLINE',
        },
        {
          id: 'account-3',
          email: 'long@lng.co',
          displayName: 'Nguyễn Thành Long',
          employeeCode: 'LNG002',
          status: 'active',
          presence: 'OFFLINE',
        },
      ],
    })
    renderPage()

    // 1. Search unaccented "tung" matches "Tạ Khánh Tùng"
    fireEvent.change(await screen.findByPlaceholderText('Search Messenger'), {
      target: { value: 'tung' },
    })
    expect(screen.queryByRole('button', { name: /Nguyễn Thành Long/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tạ Khánh Tùng/i })).toBeVisible()

    // 2. Search unaccented "thanh" matches "Nguyễn Thành Long"
    fireEvent.change(screen.getByPlaceholderText('Search Messenger'), {
      target: { value: 'thanh' },
    })
    expect(screen.queryByRole('button', { name: /Tạ Khánh Tùng/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Nguyễn Thành Long/i })).toBeVisible()

    // 3. Search for employeeCode "LNG001" matches "Tạ Khánh Tùng"
    fireEvent.change(screen.getByPlaceholderText('Search Messenger'), {
      target: { value: 'LNG001' },
    })
    expect(screen.getByRole('button', { name: /Tạ Khánh Tùng/i })).toBeVisible()
    expect(screen.queryByRole('button', { name: /Nguyễn Thành Long/i })).not.toBeInTheDocument()
  })
})
