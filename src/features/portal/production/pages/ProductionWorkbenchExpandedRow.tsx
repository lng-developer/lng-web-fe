import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DeleteOutlined, DownloadOutlined, LinkOutlined, ZoomInOutlined } from '@ant-design/icons'
import { useMutation } from '@tanstack/react-query'
import { Button, Input, Popconfirm, Tooltip, Typography, Upload } from 'antd'

import { AuthenticatedMediaImage, downloadMediaAsset, downloadMediaAssets } from '@/shared/media'
import { StatusTag, useFeedbackToast, ZoomableImage } from '@/shared/ui'

import {
  type FileCheck,
  type FileDecision,
  type ManualScaledOutput,
  type ProductionTask,
  uploadManualScaledOutput,
} from '../api/productionApi'
import { formatCustomization } from './inspectionReference'
import { formatProductionError, formatSlotLabel } from '../utils/productionFeedback'
import { ManualSlotUploadModal } from './ManualSlotUploadModal'
import styles from './ProductionWorkbenchPage.module.scss'

function productUrl(task: ProductionTask) {
  const channel =
    task.orderItem?.salesChannelCode ||
    task.salesChannelCode ||
    task.listing?.salesChannelCode ||
    task.scaleContext?.use?.listing?.salesChannelCode
  const asin = task.orderItem?.asin || task.listing?.asin || task.scaleContext?.use?.listing?.asin
  const etsyListingId =
    task.orderItem?.etsyListingId ||
    task.orderItem?.externalListingId ||
    task.listing?.etsyListingId ||
    task.scaleContext?.use?.listing?.etsyListingId
  if (channel === 'ETSY' && etsyListingId) return `https://www.etsy.com/listing/${etsyListingId}`
  if (asin) return `https://www.amazon.com/dp/${asin}`
  if (etsyListingId) return `https://www.etsy.com/listing/${etsyListingId}`
  return null
}

function TaskNoteEditor({
  initialValue,
  saving,
  onSave,
}: {
  readonly initialValue: string
  readonly saving: boolean
  readonly onSave: (value: string) => void
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState(initialValue)

  return (
    <div className={styles.noteEditor}>
      <Typography.Text type="secondary">{t('portal.production.designNote')}</Typography.Text>
      <Input.TextArea
        value={value}
        placeholder={t('portal.production.designNote')}
        autoSize={{ minRows: 1, maxRows: 3 }}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button loading={saving} disabled={value === initialValue} onClick={() => onSave(value)}>
        {t('portal.production.saveNote')}
      </Button>
    </div>
  )
}

function ManualSlotUploadAction({
  taskId,
  existingSlotKeys,
  onUploaded,
}: {
  readonly taskId: string
  readonly existingSlotKeys: string[]
  readonly onUploaded: () => void | Promise<void>
}) {
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const [open, setOpen] = useState(false)
  const upload = useMutation({
    mutationFn: (input: ManualScaledOutput) => uploadManualScaledOutput(taskId, input),
    onSuccess: async (_, variables) => {
      setOpen(false)
      await onUploaded()
      const slotName = formatSlotLabel(variables.slotKey, variables.slotLabel)
      toast(
        'success',
        t('portal.production.feedback.addSlotSuccessTitle'),
        t('portal.production.feedback.addSlotSuccessDescription', { slot: slotName }),
      )
    },
    onError: (error) => {
      const { title, description } = formatProductionError(
        error,
        t('portal.production.feedback.defaultFailedTitle'),
      )
      toast('error', title, description)
    },
  })

  return (
    <>
      <Button size="small" onClick={() => setOpen(true)}>
        {t('portal.production.addManualSlot')}
      </Button>
      {open ? (
        <ManualSlotUploadModal
          open
          saving={upload.isPending}
          existingSlotKeys={existingSlotKeys}
          onClose={() => setOpen(false)}
          onSubmit={(input) => upload.mutate(input)}
        />
      ) : null}
    </>
  )
}

export function ProductionWorkbenchExpandedRow({
  task,
  tab,
  viewMode = 'general',
  canScale,
  canQc,
  currentUserId,
  claimingTaskId,
  decisions,
  savingNoteTaskId,
  submittingQc,
  submittingScale,
  uploadingFileCheckIds,
  onSaveNote,
  onSubmitQc,
  onSubmitScaleForQc,
  onUploadScaledOutput,
  onInspectSlot,
  onPassSlot,
  onManualSlotUploaded,
  onOpenManualSlotUpload,
  onDeleteSlot,
  onClaimTask,
}: {
  readonly task: ProductionTask
  readonly tab: 'scale' | 'blocked' | 'qc' | 'all' | 'ready' | 'sent' | 'cancelled' | string
  readonly viewMode?: 'scale' | 'qc' | 'general'
  readonly canScale: boolean
  readonly canQc: boolean
  readonly currentUserId?: string
  readonly claimingTaskId?: string
  readonly decisions: Record<string, FileDecision>
  readonly savingNoteTaskId?: string
  readonly submittingQc: boolean
  readonly submittingScale: boolean
  readonly uploadingFileCheckIds: ReadonlySet<string>
  readonly onSaveNote: (taskId: string, note: string) => void
  readonly onSubmitQc: (task: ProductionTask, fileDecisions: FileDecision[]) => void
  readonly onSubmitScaleForQc: (taskId: string) => void
  readonly onUploadScaledOutput: (
    taskId: string,
    fileCheckId: string,
    file: File,
  ) => void | Promise<void>
  readonly onInspectSlot: (task: ProductionTask, check: FileCheck, readonly?: boolean) => void
  readonly onPassSlot: (checkId: string) => void
  readonly onManualSlotUploaded: () => void | Promise<void>
  readonly onOpenManualSlotUpload?: (taskId: string, existingSlotKeys: string[]) => void
  readonly onDeleteSlot?: (taskId: string, fileCheckId: string) => void | Promise<void>
  readonly onClaimTask?: (taskId: string) => void
}) {
  const { t } = useTranslation()
  const isScaleMutationLocked =
    ['READY_TO_SEND_VENDOR', 'SENT_TO_VENDOR', 'CANCELLED'].includes(task.status) ||
    task.qcStatus === 'PASSED'
  const isScaleTab =
    viewMode === 'scale'
      ? ['need_scale', 'qc_rejected'].includes(tab) ||
        (tab === 'all' && ['NEED_SCALE', 'QC_REJECTED'].includes(task.status))
      : viewMode === 'qc'
        ? false
        : ['scale', 'need_scale', 'qc_rejected'].includes(tab) ||
          (tab === 'all' && ['NEED_SCALE', 'QC_REJECTED'].includes(task.status))
  const isScale = isScaleTab && !isScaleMutationLocked
  const isQc =
    viewMode === 'scale'
      ? false
      : viewMode === 'qc'
        ? tab === 'qc' || (tab === 'all' && task.qcStatus === 'PENDING')
        : tab === 'qc' || (tab === 'all' && task.qcStatus === 'PENDING')
  const checks = task.fileChecks ?? task.qcPreviewFileChecks ?? []
  const psdTemplate = task.scaleContext?.use?.psdTemplate
  const linkedInputAssetIds = new Set(
    (task.customization?.customerInputs?.images ?? [])
      .map((image) => image.assetId)
      .filter((assetId): assetId is string => Boolean(assetId)),
  )
  const customerImages = [
    ...checks
      .filter((check) => check.sourceType === 'CUSTOMER_IMAGE' && check.inputAssetDownloadUrl)
      .map((check) => ({
        downloadUrl: check.inputAssetDownloadUrl!,
        filename: check.inputImageName,
      })),
    ...(task.customization?.imageAssets ?? [])
      .filter(
        (asset) =>
          asset.assetId && linkedInputAssetIds.has(asset.assetId) && asset.assetDownloadUrl,
      )
      .map((asset) => ({ downloadUrl: asset.assetDownloadUrl!, filename: asset.filename })),
  ].filter(
    (asset, index, all) =>
      all.findIndex((candidate) => candidate.downloadUrl === asset.downloadUrl) === index,
  )
  const customerImage = customerImages[0]?.downloadUrl
  const listingArtwork = task.mainListingImageUrl ?? task.productImageUrl
  const customizationPreviews = (task.customization?.imageAssets ?? []).filter(
    (asset) =>
      asset.assetDownloadUrl &&
      (!linkedInputAssetIds.size || !asset.assetId || !linkedInputAssetIds.has(asset.assetId)) &&
      (asset.mimeType ? asset.mimeType.startsWith('image/') : true),
  )
  const listingPreview = task.listing?.previewAssetDownloadUrl
  const isEtsy =
    task.orderItem?.salesChannelCode === 'ETSY' ||
    task.salesChannelCode === 'ETSY' ||
    task.listing?.salesChannelCode === 'ETSY' ||
    task.scaleContext?.use?.listing?.salesChannelCode === 'ETSY' ||
    Boolean(
      task.orderItem?.etsyListingId ||
      task.orderItem?.externalListingId ||
      task.listing?.etsyListingId ||
      task.scaleContext?.use?.listing?.etsyListingId,
    )
  const productIdentifier = isEtsy
    ? task.orderItem?.etsyListingId ||
      task.orderItem?.externalListingId ||
      task.listing?.etsyListingId ||
      task.scaleContext?.use?.listing?.etsyListingId ||
      '-'
    : task.orderItem?.asin || task.listing?.asin || task.scaleContext?.use?.listing?.asin || '-'
  const spUrl = productUrl(task)
  const customizationEntries = formatCustomization(task.customization?.customerInputs)
  const variantSelections =
    task.orderItem?.variantRaw
      ?.split(',')
      .map((selection) => selection.trim())
      .filter(Boolean) ?? []
  const outputChecks = checks.filter(
    (check) =>
      check.sourceType !== 'PSD_TEMPLATE' &&
      (check.required ||
        check.outputRequired ||
        check.scaleStatus === 'NEED_SCALE' ||
        Boolean(check.outputAssetDownloadUrl)),
  )
  const unavailableSlotKeys = checks
    .filter(
      (check) =>
        check.sourceType === 'PSD_TEMPLATE' ||
        outputChecks.includes(check) ||
        Boolean(check.outputAssetId),
    )
    .map((check) => check.slotKey)
  const canSubmitQc = outputChecks.length > 0 && outputChecks.every((check) => decisions[check.id])
  const canSubmitScale =
    outputChecks.length > 0 && outputChecks.every((check) => check.outputAssetDownloadUrl)
  const taskDecisions = outputChecks
    .map((check) => decisions[check.id])
    .filter((decision): decision is FileDecision => Boolean(decision))
  const size = task.vendorCostCenter?.standardSize
  const color = task.vendorCostCenter?.standardColor
  const vendorName =
    typeof task.vendorProduct?.vendor === 'string'
      ? task.vendorProduct.vendor
      : task.vendorProduct?.vendor?.name

  return (
    <div className={styles.inlineWorkspace}>
      <div className={styles.taskMeta}>
        <div className={styles.sectionHeader}>
          <div>
            <Typography.Text strong>{t('portal.production.taskContext')}</Typography.Text>
          </div>
        </div>
        <div className={styles.metaItem}>
          <Typography.Text type="secondary">{t('portal.production.vendorProduct')}</Typography.Text>
          <Typography.Text strong>
            {task.vendorProduct?.name || task.vendorProduct?.code || '-'}
          </Typography.Text>
        </div>
        <div className={styles.metaItem}>
          <Typography.Text type="secondary">{t('portal.production.vendor')}</Typography.Text>
          <Typography.Text strong>{vendorName || '-'}</Typography.Text>
        </div>
        {task.vendorCostCenter?.facilityName ? (
          <div className={styles.metaItem}>
            <Typography.Text type="secondary">{t('portal.production.facility')}</Typography.Text>
            <Typography.Text strong>{task.vendorCostCenter.facilityName}</Typography.Text>
          </div>
        ) : null}
        <div className={styles.metaItem}>
          <Typography.Text type="secondary">{t('portal.production.quantity')}</Typography.Text>
          <Typography.Text strong>{task.fulfillQty ?? '-'}</Typography.Text>
        </div>
        <div className={styles.optionGrid}>
          <div>
            <Typography.Text type="secondary">{t('portal.production.size')}</Typography.Text>
            <Typography.Text strong>{size || '-'}</Typography.Text>
          </div>
          <div>
            <Typography.Text type="secondary">{t('portal.production.color')}</Typography.Text>
            <Typography.Text strong>{color || '-'}</Typography.Text>
          </div>
        </div>
        {isQc || viewMode === 'qc' ? (
          <div className={styles.notesSummary}>
            <div>
              <Typography.Text type="secondary">
                {t('portal.production.designNote')}
              </Typography.Text>
              <Typography.Text>{task.designNote || '-'}</Typography.Text>
            </div>
          </div>
        ) : (
          <TaskNoteEditor
            initialValue={task.designNote ?? ''}
            saving={savingNoteTaskId === task.id}
            onSave={(note) => onSaveNote(task.id, note)}
          />
        )}
      </div>
      <div className={`${styles.inlineSection} ${styles.customizationSection}`}>
        <div className={styles.sectionHeader}>
          <div>
            <Typography.Text strong>{t('portal.production.customization')}</Typography.Text>
            <Typography.Text type="secondary">
              {customizationEntries.length} {t('portal.production.customerInputs')}
            </Typography.Text>
          </div>
        </div>
        <div className={styles.customizationList}>
          {customizationEntries.length ? (
            customizationEntries.map(([label, value]) => (
              <div className={styles.inputValue} key={`${label}-${value}`}>
                <Typography.Text type="secondary">{label}</Typography.Text>
                <Typography.Text>{value}</Typography.Text>
              </div>
            ))
          ) : (
            <Typography.Text type="secondary">-</Typography.Text>
          )}
        </div>
      </div>
      {variantSelections.length ? (
        <div className={`${styles.inlineSection} ${styles.customizationSection}`}>
          <div className={styles.sectionHeader}>
            <div>
              <Typography.Text strong>
                {t('portal.production.variantSelections', 'Variant selections')}
              </Typography.Text>
            </div>
          </div>
          <div className={styles.customizationList}>
            {variantSelections.map((selection) => (
              <Typography.Text key={selection}>{selection}</Typography.Text>
            ))}
          </div>
        </div>
      ) : null}
      <div className={`${styles.inlineSection} ${styles.productContext}`}>
        <div className={styles.sectionHeader}>
          <div>
            <Typography.Text strong>{t('portal.production.productInput')}</Typography.Text>
          </div>
        </div>
        <div className={styles.productIdentifiers}>
          <div>
            <Typography.Text type="secondary">
              {isEtsy
                ? t('portal.production.listingId', 'Listing ID')
                : t('portal.production.asin', 'ASIN')}
            </Typography.Text>
            <Typography.Text>{productIdentifier}</Typography.Text>
          </div>
        </div>
        <div className={styles.artworkPreview}>
          {listingArtwork ? (
            <>
              <Typography.Text type="secondary">
                {t('portal.production.mainListing', 'Main listing')}
              </Typography.Text>
              <ZoomableImage
                alt={t('portal.production.mainListing', 'Main listing')}
                src={listingArtwork}
                loading="lazy"
              />
            </>
          ) : null}
          {customerImage ? (
            <>
              <Typography.Text type="secondary">
                {t('portal.production.downloadCustomerImage', 'Customer image')}
              </Typography.Text>
              <ZoomableImage
                alt={t('portal.production.downloadCustomerImage', 'Customer image')}
                downloadUrl={customerImage}
                loading="lazy"
              />
            </>
          ) : null}
          {!listingArtwork && !customerImage && listingPreview ? (
            <ZoomableImage
              alt={t('portal.production.originalArtwork')}
              downloadUrl={listingPreview}
              loading="lazy"
            />
          ) : null}
          {!listingArtwork && !customerImage && !listingPreview
            ? t('portal.production.fileMissing')
            : null}
        </div>
        {customizationPreviews.length > 0 ? (
          <details className={styles.imageReference}>
            <summary>
              {t('portal.production.amazonCustomizationPreview', 'Amazon customization preview')}
            </summary>
            {customizationPreviews.map((asset) => (
              <ZoomableImage
                key={asset.assetId}
                alt={t(
                  'portal.production.amazonCustomizationPreview',
                  'Amazon customization preview',
                )}
                downloadUrl={asset.assetDownloadUrl}
                loading="lazy"
              />
            ))}
          </details>
        ) : null}
        <div className={styles.productActions}>
          {spUrl ? (
            <Button
              icon={<LinkOutlined />}
              onClick={() => window.open(spUrl, '_blank', 'noopener,noreferrer')}
            >
              {t('portal.production.openProduct', 'Open SP')}
            </Button>
          ) : null}
          {customerImage ? (
            <Button
              className={styles.customerImageDownload}
              icon={<DownloadOutlined />}
              onClick={() =>
                void downloadMediaAssets(
                  customerImages,
                  `${task.orderItem?.externalOrderId || task.id}-customer-images.zip`,
                )
              }
            >
              {t('portal.production.downloadCustomerImages', {
                defaultValue: 'Download customer images ({{count}})',
                count: customerImages.length,
              })}
            </Button>
          ) : null}
          {psdTemplate?.status !== 'MISSING' && psdTemplate?.assetDownloadUrl ? (
            <Button
              icon={<DownloadOutlined />}
              onClick={() => void downloadMediaAsset(psdTemplate.assetDownloadUrl!)}
            >
              {t('portal.production.downloadPsdSource')}
            </Button>
          ) : null}
        </div>
      </div>
      <div className={`${styles.inlineSection} ${styles.outputSection}`}>
        <div className={styles.requiredSlotsNote}>
          <Typography.Text strong>{t('portal.production.csNote')}</Typography.Text>
          <Typography.Text className={styles.csNoteContent} title={task.csNote || undefined}>
            {task.csNote || '-'}
          </Typography.Text>
        </div>
        <div className={styles.requiredSlotsContent}>
          <div className={styles.sectionHeader}>
            <div>
              <Typography.Text strong>{t('portal.production.requiredSlots')}</Typography.Text>
              <Typography.Text type="secondary">
                {outputChecks.length > 0 ? (
                  <>
                    {outputChecks.length} {t('portal.production.outputsRequired')}
                  </>
                ) : (
                  t('portal.production.noOutputFilesYet')
                )}
              </Typography.Text>
            </div>
            {isScale && canScale ? (
              onOpenManualSlotUpload ? (
                <Button
                  size="small"
                  onClick={() => onOpenManualSlotUpload(task.id, unavailableSlotKeys)}
                >
                  {t('portal.production.addManualSlot')}
                </Button>
              ) : (
                <ManualSlotUploadAction
                  taskId={task.id}
                  existingSlotKeys={unavailableSlotKeys}
                  onUploaded={onManualSlotUploaded}
                />
              )
            ) : isScale && !canScale && !task.assignedDesignUserId && onClaimTask ? (
              <Button
                type="primary"
                loading={claimingTaskId === task.id}
                onClick={() => onClaimTask(task.id)}
              >
                {t('portal.production.claimTask', { defaultValue: 'Nhận việc (Claim)' })}
              </Button>
            ) : null}
          </div>
          <div className={styles.inlineSlots}>
            {outputChecks.map((check) => {
              const uploading = uploadingFileCheckIds.has(check.id)
              const slotLabel = check.slotLabel || check.slotKey
              const canInspect = isQc
                ? canQc
                : isScale
                  ? canScale && Boolean(check.outputAssetDownloadUrl)
                  : Boolean(check.outputAssetDownloadUrl)
              const hasRework =
                (isScale || viewMode === 'scale') &&
                check.qcStatus === 'REJECTED' &&
                Boolean(check.note?.trim())
              const preview = (
                <div className={styles.slotOutput}>
                  {check.outputAssetDownloadUrl ? (
                    <AuthenticatedMediaImage
                      downloadUrl={check.outputAssetDownloadUrl}
                      alt={t('portal.production.scaled')}
                    />
                  ) : (
                    <span className={styles.outputPlaceholder}>
                      {t('portal.production.outputMissing')}
                    </span>
                  )}
                </div>
              )
              return (
                <div
                  className={`${styles.inlineSlot} ${hasRework ? styles.inlineSlotWithRework : ''}`}
                  key={check.id}
                >
                  <div className={styles.slotHeader}>
                    <div className={styles.slotIdentity}>
                      <Typography.Text strong>{slotLabel}</Typography.Text>
                      <StatusTag status={check.outputAssetDownloadUrl ? 'operational' : 'pending'}>
                        {check.outputAssetDownloadUrl
                          ? t('portal.production.outputReady')
                          : t('portal.production.outputMissing')}
                      </StatusTag>
                    </div>
                    {isScale && canScale && check.sourceType !== 'PSD_TEMPLATE' ? (
                      <Popconfirm
                        title={t('portal.production.confirmDeleteSlot')}
                        description={t('portal.production.confirmDeleteSlotDesc')}
                        okText={t('common.delete')}
                        cancelText={t('common.cancel')}
                        okButtonProps={{ danger: true }}
                        onConfirm={() => onDeleteSlot?.(task.id, check.id)}
                      >
                        <Button
                          type="text"
                          danger
                          size="small"
                          icon={<DeleteOutlined />}
                          aria-label={t('common.delete')}
                        />
                      </Popconfirm>
                    ) : null}
                  </div>
                  {canInspect ? (
                    <button
                      className={styles.slotPreviewButton}
                      type="button"
                      aria-label={t('portal.production.inspectArtwork', { slot: slotLabel })}
                      onClick={() =>
                        viewMode === 'scale' || isScale || !isQc || !canQc
                          ? onInspectSlot(task, check, true)
                          : onInspectSlot(task, check)
                      }
                    >
                      {preview}
                      <ZoomInOutlined aria-hidden className={styles.slotInspectIcon} />
                    </button>
                  ) : (
                    preview
                  )}
                  {hasRework ? (
                    <div className={styles.rejectionNote}>
                      <Typography.Text strong>
                        {t('portal.production.qcReworkRequired')}
                      </Typography.Text>
                      <Typography.Text>{check.note}</Typography.Text>
                    </div>
                  ) : null}
                  <div className={styles.slotActions}>
                    {isScale && canScale ? (
                      <Upload
                        disabled={uploading}
                        showUploadList={false}
                        beforeUpload={(file) => {
                          void onUploadScaledOutput(task.id, check.id, file)
                          return false
                        }}
                      >
                        <Button loading={uploading} disabled={uploading} type="primary">
                          {t('portal.production.uploadOutput')}
                        </Button>
                      </Upload>
                    ) : isScale && !canScale ? (
                      !task.assignedDesignUserId && onClaimTask ? (
                        <Tooltip
                          title={t('portal.production.claimToUpload', {
                            defaultValue: 'Nhận task để tải lên file scale',
                          })}
                        >
                          <Button
                            type="dashed"
                            loading={claimingTaskId === task.id}
                            onClick={() => onClaimTask(task.id)}
                          >
                            {t('portal.production.claimShort', { defaultValue: 'Nhận việc' })}
                          </Button>
                        </Tooltip>
                      ) : (
                        <Tooltip
                          title={
                            task.assignedDesignUserId && task.assignedDesignUserId !== currentUserId
                              ? t('portal.production.assignedToOther', {
                                  name:
                                    task.assignedDesigner?.fullName ||
                                    task.assignedDesigner?.employeeCode ||
                                    'người khác',
                                  defaultValue: `Đang được giao cho: ${
                                    task.assignedDesigner?.fullName ||
                                    task.assignedDesigner?.employeeCode ||
                                    'người khác'
                                  }`,
                                })
                              : undefined
                          }
                        >
                          <span>
                            <Button disabled type="dashed">
                              {t('portal.production.uploadOutput')}
                            </Button>
                          </span>
                        </Tooltip>
                      )
                    ) : null}
                    {isQc && canQc && check.outputAssetDownloadUrl ? (
                      <Button
                        type={decisions[check.id]?.decision === 'PASSED' ? 'primary' : 'default'}
                        onClick={() => onPassSlot(check.id)}
                      >
                        {t('portal.production.passSlot')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
          {isQc && canQc ? (
            <Button
              type="primary"
              disabled={!canSubmitQc}
              loading={submittingQc}
              onClick={() => onSubmitQc(task, taskDecisions)}
            >
              {t('portal.production.submitQc')}
            </Button>
          ) : null}
          {isScale && canScale && canSubmitScale ? (
            <Button
              type="primary"
              loading={submittingScale}
              onClick={() => onSubmitScaleForQc(task.id)}
            >
              {t('portal.production.submitScaleQc')}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default ProductionWorkbenchExpandedRow
