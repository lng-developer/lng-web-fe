import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import {
  listChatMessages,
  sendChatMessage,
  syncTeamsChat,
  type ChatMessage,
} from '@/features/portal/chat/api/chatApi'
import attachmentStyles from '@/features/portal/chat/components/ChatAttachments.module.scss'
import { QuickChatBox } from '@/features/portal/chat/components/QuickChatBox'
import { uploadMediaAsset } from '@/features/portal/media/api/mediaApi'
import { downloadMediaAsset } from '@/shared/media'

vi.mock('@/features/portal/chat/api/chatApi', () => ({
  listChatMessages: vi.fn(),
  sendChatMessage: vi.fn(),
  syncTeamsChat: vi.fn().mockResolvedValue({ status: 'SYNCED', syncedCount: 0 }),
}))
vi.mock('@/shared/media', () => ({
  AuthenticatedMediaImage: ({ alt }: { alt: string }) => <img alt={alt} />,
  downloadMediaAsset: vi.fn().mockResolvedValue(undefined),
  useAuthenticatedMediaUrl: (url: string | null) => ({ url, loading: false, error: null }),
}))
vi.mock('@/features/portal/media/api/mediaApi', () => ({ uploadMediaAsset: vi.fn() }))

const message: ChatMessage = {
  id: 'm1',
  conversationId: 'c1',
  senderAccountId: 'other',
  body: 'Oldest visible message',
  assetIds: [],
  mentions: [],
  replyToMessageId: null,
  editedAt: null,
  deletedAt: null,
  createdAt: '2026-10-15T00:00:00Z',
  updatedAt: '2026-10-15T00:00:00Z',
}
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <QuickChatBox
        conversationId="c1"
        currentAccountId="me"
        isMinimized={false}
        isUnread={false}
        participantById={new Map([['other', { id: 'other', email: 'other@lngwork.co' }]])}
        conversation={{
          id: 'c1',
          type: 'DIRECT',
          title: null,
          shopId: null,
          relatedResource: null,
          participantAccountIds: ['me', 'other'],
          lastMessageAt: message.createdAt,
          lastMessagePreview: message.body,
          lastMessageSenderAccountId: 'other',
          unreadCount: 0,
          hasUnreadFromOthers: false,
          createdAt: message.createdAt,
          updatedAt: message.createdAt,
        }}
        onToggleMinimize={() => {}}
        onClose={() => {}}
        onMarkRead={() => {}}
        socketReady
      />
    </QueryClientProvider>,
  )
}
afterEach(cleanup)
it('focuses the original reply message after loading an older history page', async () => {
  vi.mocked(listChatMessages).mockResolvedValueOnce({
    items: [
      {
        ...message,
        replyToMessageId: 'older',
        replyToMessage: {
          id: 'older',
          senderAccountId: 'other',
          body: 'Older original',
          attachmentCount: 0,
        },
      },
    ],
    pagination: { page: 1, limit: 50, total: 51 },
  })
  vi.mocked(listChatMessages).mockResolvedValueOnce({
    items: [{ ...message, id: 'older', body: 'Older original', createdAt: '2026-10-14T00:00:00Z' }],
    pagination: { page: 2, limit: 50, total: 51 },
  })
  mount()

  fireEvent.click(await screen.findByRole('button', { name: 'Go to original message' }))

  const original = await screen.findByText('Older original', {
    selector: '[data-chat-message-id="older"] *',
  })
  await waitFor(() => expect(original.closest('[data-chat-message-id]')).toHaveFocus())
  expect(listChatMessages).toHaveBeenCalledWith(
    'c1',
    { page: 2, limit: 50 },
    expect.any(AbortSignal),
  )
})
it('finds the original when a new message moves it into an already loaded history page', async () => {
  const messages = Array.from({ length: 100 }, (_, index) => ({
    ...message,
    id: `message-${index + 1}`,
    body: `Message ${index + 1}`,
    createdAt: new Date(Date.UTC(2026, 9, 15, 0, index)).toISOString(),
  }))
  const withReply = (reply: ChatMessage, original: ChatMessage): ChatMessage => ({
    ...reply,
    replyToMessageId: original.id,
    replyToMessage: {
      id: original.id,
      senderAccountId: original.senderAccountId,
      body: original.body,
      attachmentCount: 0,
    },
  })
  messages[99] = withReply(messages[99], messages[0])
  const original = messages[50]
  const newReply = withReply(
    {
      ...messages[99],
      id: 'message-101',
      body: 'New reply',
      createdAt: new Date(Date.UTC(2026, 9, 15, 0, 100)).toISOString(),
    },
    original,
  )
  vi.mocked(listChatMessages).mockImplementation(async (_id, params) => {
    const page = Number(params?.page)
    const limit = Number(params?.limit)
    const newestFirst = [...messages].reverse()
    return {
      items: newestFirst.slice((page - 1) * limit, page * limit).reverse(),
      pagination: { page, limit, total: messages.length },
    }
  })
  vi.mocked(sendChatMessage).mockImplementationOnce(async () => {
    messages.push(newReply)
    return newReply
  })
  const { container } = mount()

  fireEvent.click(await screen.findByRole('button', { name: 'Go to original message' }))
  await waitFor(() =>
    expect(container.querySelector('[data-chat-message-id="message-1"]')).toHaveFocus(),
  )

  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'New reply' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  const replyRow = (await screen.findByText('New reply')).closest<HTMLElement>(
    '[data-chat-message-id="message-101"]',
  )!
  fireEvent.click(within(replyRow).getByRole('button', { name: 'Go to original message' }))

  await waitFor(() =>
    expect(container.querySelector('[data-chat-message-id="message-51"]')).toHaveFocus(),
  )
  const previousReply = container.querySelector<HTMLElement>(
    '[data-chat-message-id="message-100"]',
  )!
  fireEvent.click(within(previousReply).getByRole('button', { name: 'Go to original message' }))
  await waitFor(() =>
    expect(container.querySelector('[data-chat-message-id="message-1"]')).toHaveFocus(),
  )
})

it('replies to a selected message and supports cancelling the quote', async () => {
  vi.mocked(sendChatMessage).mockResolvedValue({
    ...message,
    id: 'reply',
    body: 'Reply text',
    replyToMessageId: 'm1',
  })
  mount()
  fireEvent.click(await screen.findByRole('button', { name: 'Reply' }))
  expect(screen.getByRole('button', { name: 'Cancel reply' })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel reply' }))
  expect(screen.queryByRole('button', { name: 'Cancel reply' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Reply' }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Reply text' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() =>
    expect(sendChatMessage).toHaveBeenCalledWith('c1', {
      body: 'Reply text',
      assetIds: [],
      replyToMessageId: 'm1',
    }),
  )
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Cancel reply' })).not.toBeInTheDocument(),
  )
})
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listChatMessages).mockImplementation(async (_id, params) => ({
    items: params?.limit === 50 ? [message] : [],
    pagination: { page: 1, limit: Number(params?.limit), total: 50 },
  }))
})
it('loads the same history window as Messenger', async () => {
  mount()
  expect(await screen.findByText('Oldest visible message')).toBeVisible()
})

it('scrolls to a new message when the history window remains at fifty items', async () => {
  const scroll = vi.fn()
  const previous = HTMLElement.prototype.scrollIntoView
  HTMLElement.prototype.scrollIntoView = scroll
  try {
    const items = Array.from({ length: 50 }, (_, i) => ({
      ...message,
      id: `m${i}`,
      createdAt: new Date(Date.UTC(2026, 9, 15, 0, i)).toISOString(),
    }))
    vi.mocked(listChatMessages).mockResolvedValue({
      items,
      pagination: { page: 1, limit: 50, total: 50 },
    })
    vi.mocked(sendChatMessage).mockResolvedValue({
      ...message,
      id: 'new',
      body: 'Newest',
      createdAt: '2026-10-15T01:00:00Z',
    })
    mount()
    await waitFor(() => expect(scroll).toHaveBeenCalled())
    scroll.mockClear()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Newest' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findByText('Newest')
    await waitFor(() => expect(scroll).toHaveBeenCalled())
  } finally {
    HTMLElement.prototype.scrollIntoView = previous
  }
})
it('renders an image-only message without a bubble or filename', async () => {
  vi.mocked(listChatMessages).mockResolvedValue({
    items: [
      {
        ...message,
        senderAccountId: 'me',
        body: '',
        assetIds: ['a1'],
        assets: [
          {
            id: 'a1',
            mimeType: 'image/png',
            originalFilename: 'proof.png',
            size: 100,
            downloadUrl: '/api/media/assets/a1/download',
          },
        ],
      },
    ],
    pagination: { page: 1, limit: 50, total: 1 },
  })
  mount()
  const image = await screen.findByRole('img', { name: /proof\.png|Image attachment/ })
  expect(screen.queryByText('proof.png')).not.toBeInTheDocument()
  expect(image.closest(`.${attachmentStyles.imageOnly}`)).not.toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'View image' }))
  const preview = await screen.findByRole('dialog', { name: 'Image attachment' })
  expect(within(preview).getByRole('img', { name: 'Image attachment' })).toHaveAttribute(
    'src',
    '/api/media/assets/a1/download',
  )
  expect(downloadMediaAsset).not.toHaveBeenCalled()
  const downloadButton = within(preview).getByRole('button', { name: 'Download image' })
  const zoomButton = within(preview).getByRole('button', { name: 'zoomIn' })
  expect(downloadButton.parentElement).toBe(zoomButton.parentElement)
  fireEvent.click(downloadButton)
  await waitFor(() =>
    expect(downloadMediaAsset).toHaveBeenCalledWith('/api/media/assets/a1/download', 'proof.png'),
  )
  fireEvent.click(within(preview).getByRole('button', { name: 'close' }))
  expect(preview).not.toBeInTheDocument()
})
it('syncs Teams for an opened direct chat', async () => {
  mount()
  await waitFor(() => expect(syncTeamsChat).toHaveBeenCalledWith('c1'))
})
it('downloads files through authenticated media and reports download failures', async () => {
  vi.mocked(listChatMessages).mockResolvedValue({
    items: [
      {
        ...message,
        body: '',
        assetIds: ['a1'],
        assets: [
          {
            id: 'a1',
            mimeType: 'application/pdf',
            originalFilename: 'proof.pdf',
            size: 100,
            downloadUrl: '/api/media/assets/a1/download',
          },
        ],
      },
    ],
    pagination: { page: 1, limit: 50, total: 1 },
  })
  vi.mocked(downloadMediaAsset).mockRejectedValueOnce(new Error('Access denied'))
  mount()
  fireEvent.click(await screen.findByRole('button', { name: /proof.pdf/ }))
  await waitFor(() =>
    expect(downloadMediaAsset).toHaveBeenCalledWith('/api/media/assets/a1/download', 'proof.pdf'),
  )
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to download the attachment')
})
it('supplies the theme color for outgoing messages outside the app root', async () => {
  vi.mocked(listChatMessages).mockResolvedValueOnce({
    items: [{ ...message, senderAccountId: 'me' }],
    pagination: { page: 1, limit: 50, total: 1 },
  })
  mount()
  const own = await screen.findByText(message.body)
  expect(own.closest('section')?.style.getPropertyValue('--ant-color-primary')).toBeTruthy()
})

it.each(['Enter', 'Send'])(
  'keeps focus on %s, preserves the next draft and sends once',
  async (method) => {
    let finish!: (sent: ChatMessage) => void
    vi.mocked(sendChatMessage).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    mount()
    await screen.findByText(message.body)
    const input = screen.getByRole('textbox')
    input.focus()
    fireEvent.change(input, { target: { value: 'First text' } })
    if (method === 'Enter') fireEvent.keyDown(input, { key: 'Enter' })
    else {
      const send = screen.getByRole('button', { name: 'Send' })
      send.focus()
      fireEvent.click(send)
    }
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    expect(input).toBeEnabled()
    expect(input).toHaveFocus()
    expect(input).toHaveValue('')
    fireEvent.change(input, { target: { value: 'Second text' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    finish({ ...message, id: 'm2', senderAccountId: 'me', body: 'First text' })
    expect(await screen.findByText('First text')).toBeVisible()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled())
    expect(input).toHaveFocus()
    expect(input).toHaveValue('Second text')
    expect(sendChatMessage).toHaveBeenCalledTimes(1)
  },
)

it('keeps a newer draft and shows the text that failed without stealing focus', async () => {
  let fail!: (error: Error) => void
  vi.mocked(sendChatMessage).mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        fail = reject
      }),
  )
  mount()
  await screen.findByText(message.body)
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'Failed text' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
  fireEvent.change(input, { target: { value: 'New draft' } })
  const close = screen.getByRole('button', { name: 'Close' })
  close.focus()
  fail(new Error('Connection lost'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed text')
  expect(input).toHaveValue('New draft')
  expect(close).toHaveFocus()
})

it('shows a sent message even when the socket echo is lost', async () => {
  vi.mocked(sendChatMessage).mockResolvedValue({
    ...message,
    id: 'm2',
    senderAccountId: 'me',
    body: 'Sent without echo',
  })
  mount()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Sent without echo' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(await screen.findByText('Sent without echo')).toBeVisible()
})

it('previews pasted images locally, removes one and sends the other with text on Enter', async () => {
  const revoke = vi.fn()
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = vi
        .fn()
        .mockReturnValueOnce('blob:first')
        .mockReturnValueOnce('blob:second')
      static revokeObjectURL = revoke
    },
  )
  try {
    const first = new File(['a'], 'image.png', { type: 'image/png' })
    const second = new File(['b'], 'image.png', { type: 'image/png' })
    vi.mocked(uploadMediaAsset).mockResolvedValueOnce({ id: 'img2' } as Awaited<
      ReturnType<typeof uploadMediaAsset>
    >)
    vi.mocked(sendChatMessage).mockResolvedValueOnce({
      ...message,
      id: 'sent',
      body: 'Caption',
      assetIds: ['img2'],
    })
    mount()
    await screen.findByText(message.body)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'Caption' } })
    expect(fireEvent.paste(input, { clipboardData: { files: [], items: [] } })).toBe(true)
    expect(fireEvent.paste(input, { clipboardData: { files: [first, second] } })).toBe(false)
    expect(screen.getAllByRole('img', { name: 'image.png' })).toHaveLength(2)
    expect(uploadMediaAsset).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove image.png' })[0])
    expect(revoke).toHaveBeenCalledWith('blob:first')
    expect(input).toHaveFocus()
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() =>
      expect(sendChatMessage).toHaveBeenCalledWith('c1', { body: 'Caption', assetIds: ['img2'] }),
    )
    expect(uploadMediaAsset).toHaveBeenCalledTimes(1)
    expect(vi.mocked(uploadMediaAsset).mock.calls[0][0]).toBe(second)
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:second'))
    expect(input).toHaveFocus()
  } finally {
    cleanup()
    vi.unstubAllGlobals()
  }
})

it('accepts dropped images on the popup and blocks an oversized batch before upload', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:drop'
      static revokeObjectURL = vi.fn()
    },
  )
  try {
    mount()
    const file = new File(['drop'], 'drop.jpg', { type: 'image/jpeg' })
    const region = screen.getByRole('region')
    const dataTransfer = { files: [file], types: ['Files'] }
    expect(fireEvent.dragOver(region, { dataTransfer })).toBe(false)
    expect(fireEvent.drop(region, { dataTransfer })).toBe(false)
    expect(screen.getByRole('img', { name: 'drop.jpg' })).toBeVisible()
    expect(screen.getByRole('textbox')).toHaveFocus()
    fireEvent.paste(screen.getByRole('textbox'), { clipboardData: { files: Array(20).fill(file) } })
    expect(screen.getByRole('alert')).toHaveTextContent('20')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(uploadMediaAsset).not.toHaveBeenCalled()
  } finally {
    cleanup()
    vi.unstubAllGlobals()
  }
})

it('uploads and sends an attachment without text, then clears the selection', async () => {
  vi.mocked(uploadMediaAsset).mockResolvedValue({
    id: 'a2',
    originalFilename: 'draft.pdf',
    mimeType: 'application/pdf',
    size: 5,
    provider: 'LOCAL',
    resourceType: null,
    ownerType: null,
    status: 'ACTIVE',
    downloadUrl: '/api/media/assets/a2/download',
    createdAt: message.createdAt,
  })
  vi.mocked(sendChatMessage).mockResolvedValue({ ...message, id: 'm2', body: '', assetIds: ['a2'] })
  const { container } = mount()
  const input = container.querySelector('input[type="file"]')
  expect(input).not.toBeNull()
  const file = new File(['proof'], 'draft.pdf', { type: 'application/pdf' })
  fireEvent.change(input!, { target: { files: [file] } })
  expect(await screen.findByText('draft.pdf')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() =>
    expect(sendChatMessage).toHaveBeenCalledWith('c1', { body: '', assetIds: ['a2'] }),
  )
  expect(uploadMediaAsset).toHaveBeenCalledWith(file)
  await waitFor(() => expect(screen.queryByText('draft.pdf')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
})

it('keeps the draft and file after an upload failure without sending an incomplete message', async () => {
  vi.mocked(uploadMediaAsset).mockRejectedValueOnce(new Error('Upload failed'))
  const { container } = mount()
  const input = container.querySelector('input[type="file"]')
  expect(input).not.toBeNull()
  fireEvent.change(input!, { target: { files: [new File(['proof'], 'draft.pdf')] } })
  await screen.findByText('draft.pdf')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Please review' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to send')
  expect(screen.getByRole('textbox')).toHaveValue('Please review')
  expect(screen.getByText('draft.pdf')).toBeVisible()
  expect(sendChatMessage).not.toHaveBeenCalled()
})

it('allows removing a selected file before sending', async () => {
  const { container } = mount()
  const input = container.querySelector('input[type="file"]')
  expect(input).not.toBeNull()
  fireEvent.change(input!, { target: { files: [new File(['proof'], 'draft.pdf')] } })
  fireEvent.click(await screen.findByRole('button', { name: 'Remove draft.pdf' }))
  expect(screen.queryByText('draft.pdf')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  expect(uploadMediaAsset).not.toHaveBeenCalled()
})

it('locks attachments during upload and reuses the uploaded file after a send failure', async () => {
  let finishUpload!: (asset: Awaited<ReturnType<typeof uploadMediaAsset>>) => void
  vi.mocked(uploadMediaAsset).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishUpload = resolve
      }),
  )
  vi.mocked(sendChatMessage)
    .mockRejectedValueOnce(new Error('Send failed'))
    .mockResolvedValueOnce({ ...message, id: 'm3', body: 'Review', assetIds: ['a3'] })
  const { container } = mount()
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [new File(['proof'], 'retry.pdf')] },
  })
  await screen.findByText('retry.pdf')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Review' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Attach' })).toBeDisabled())
  expect(screen.getByRole('textbox')).toHaveFocus()
  expect(screen.getByRole('button', { name: 'Remove retry.pdf' })).toBeDisabled()
  finishUpload({
    id: 'a3',
    originalFilename: 'retry.pdf',
    mimeType: 'application/pdf',
    size: 5,
    provider: 'LOCAL',
    resourceType: null,
    ownerType: null,
    status: 'ACTIVE',
    downloadUrl: '/api/media/assets/a3/download',
    createdAt: message.createdAt,
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to send')
  expect(screen.getByRole('textbox')).toHaveValue('Review')
  expect(screen.getByText('retry.pdf')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() => expect(screen.getByRole('textbox')).toHaveValue(''))
  expect(uploadMediaAsset).toHaveBeenCalledTimes(1)
  expect(sendChatMessage).toHaveBeenLastCalledWith('c1', { body: 'Review', assetIds: ['a3'] })
})
