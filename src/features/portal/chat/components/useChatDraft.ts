import { useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { uploadMediaAsset } from '@/features/portal/media/api/mediaApi'
import type { ChatMessage, SendChatMessageInput } from '../api/chatApi'
import { receiveChatMessage } from '../api/chatQueries'

export const MAX_CHAT_FILES = 20
type DraftFile = { uid: number; file: File }
type Draft = { text: string; files: DraftFile[]; replyTo: ChatMessage | null }
const empty: Draft = { text: '', files: [], replyTo: null }

function imagesFrom(data: DataTransfer) {
  const files = Array.from(data.files ?? [])
  if (files.length) return files.filter((file) => file.type.startsWith('image/'))
  return Array.from(data.items ?? [])
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null)
}

export function useChatDraft(
  conversationId: string | null,
  focus: () => void,
  sendMessage: (id: string, input: SendChatMessageInput) => Promise<ChatMessage>,
) {
  const client = useQueryClient()
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const nextUid = useRef(0)
  const uploaded = useRef(new WeakMap<File, string>())
  const draft = conversationId ? (drafts[conversationId] ?? empty) : empty

  function update(id: string | null, change: (current: Draft) => Partial<Draft>) {
    if (!id) return
    setDrafts((all) => {
      const current = all[id] ?? empty
      return { ...all, [id]: { ...current, ...change(current) } }
    })
  }

  const mutation = useMutation({
    mutationFn: async ({ id, content }: { id: string; content: Draft }) => {
      const assetIds: string[] = []
      for (const { file } of content.files) {
        let assetId = uploaded.current.get(file)
        if (!assetId) {
          assetId = (await uploadMediaAsset(file)).id
          uploaded.current.set(file, assetId)
        }
        assetIds.push(assetId)
      }
      return sendMessage(id, {
        body: content.text.trim(),
        assetIds,
        ...(content.replyTo ? { replyToMessageId: content.replyTo.id } : {}),
      })
    },
    onSuccess: async (message, { id }) => {
      await receiveChatMessage(client, message)
      update(id, () => ({ files: [], replyTo: null }))
    },
    onError: (_error, { id, content }) => {
      update(id, (current) => ({ text: current.text || content.text }))
    },
  })

  const pending = mutation.isPending
  const canSend = Boolean(
    conversationId &&
    !pending &&
    draft.files.length <= MAX_CHAT_FILES &&
    (draft.text.trim() || draft.files.length),
  )
  function send() {
    if (!canSend || !conversationId) return
    focus()
    mutation.mutate({ id: conversationId, content: draft })
    update(conversationId, () => ({ text: '' }))
  }

  function add(files: File[]) {
    if (!conversationId || pending || !files.length) return
    const additions = files.map((file) => ({ uid: ++nextUid.current, file }))
    update(conversationId, (current) => ({ files: [...current.files, ...additions] }))
    focus()
  }

  return {
    ...draft,
    pending,
    canSend,
    send,
    failed:
      mutation.isError && mutation.variables.id === conversationId
        ? mutation.variables.content
        : null,
    setText: (text: string) => update(conversationId, () => ({ text })),
    setReplyTo: (replyTo: ChatMessage | null) => update(conversationId, () => ({ replyTo })),
    remove: (uid: number) => {
      update(conversationId, (current) => ({
        files: current.files.filter((entry) => entry.uid !== uid),
      }))
      focus()
    },
    beforeUpload: (file: File) => {
      add([file])
      return false
    },
    onPaste: (event: ClipboardEvent) => {
      const images = imagesFrom(event.clipboardData)
      if (!images.length) return
      event.preventDefault()
      add(images)
    },
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      event.dataTransfer.dropEffect = conversationId && !pending ? 'copy' : 'none'
    },
    onDrop: (event: DragEvent) => {
      const images = imagesFrom(event.dataTransfer)
      if (images.length || event.dataTransfer.files?.length) event.preventDefault()
      add(images)
    },
  }
}
