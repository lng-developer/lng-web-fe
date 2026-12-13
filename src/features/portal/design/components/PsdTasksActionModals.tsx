import type { FC } from 'react'
import { useTranslation } from 'react-i18next'
import type { UploadFile } from 'antd'
import { Button, Input, Progress, Select, Typography } from 'antd'

import { ConfirmDangerModal, FeedbackAlert, FileUpload, PopupModal } from '@/shared/ui'

const { Text } = Typography

export interface PsdTasksActionModalsProps {
  // Assign modal
  assignModalOpen: boolean
  onCloseAssignModal: () => void
  onConfirmAssign: () => void
  selectedDesignerId?: string
  onSelectDesignerId: (id?: string) => void
  designerOptions: Array<{ label: string; value: string }>
  assigneesError: boolean
  retryAssignees: () => void
  isLoadingAssignees?: boolean
  isAssigning: boolean
  isReassign: boolean
  canConfirmAssignment: boolean

  // Reject modal
  rejectModalOpen: boolean
  onCloseRejectModal: () => void
  onConfirmReject: () => void
  rejectReason: string
  onRejectReasonChange: (reason: string) => void
  isRejecting: boolean

  // Reopen modal
  reopenModalOpen: boolean
  onCloseReopenModal: () => void
  onConfirmReopen: () => void
  reopenReason: string
  onReopenReasonChange: (reason: string) => void
  isReopening: boolean

  // Upload modal
  directPsdUpload?: boolean
  uploadModalOpen: boolean
  onCloseUploadModal: () => void
  onConfirmUpload: () => void
  uploadFiles: UploadFile[]
  onUploadFilesChange: (files: UploadFile[]) => void
  uploadNote: string
  onUploadNoteChange: (note: string) => void
  uploadProgress: number
  isSubmittingUpload: boolean

  // Delete modal
  deleteModalOpen: boolean
  onCloseDeleteModal: () => void
  onConfirmDelete: () => void
  isDeleting: boolean
}

export const PsdTasksActionModals: FC<PsdTasksActionModalsProps> = ({
  assignModalOpen,
  onCloseAssignModal,
  onConfirmAssign,
  selectedDesignerId,
  onSelectDesignerId,
  designerOptions,
  assigneesError,
  retryAssignees,
  isLoadingAssignees,
  isAssigning,
  isReassign,
  canConfirmAssignment,
  rejectModalOpen,
  onCloseRejectModal,
  onConfirmReject,
  rejectReason,
  onRejectReasonChange,
  isRejecting,
  reopenModalOpen,
  onCloseReopenModal,
  onConfirmReopen,
  reopenReason,
  onReopenReasonChange,
  isReopening,
  directPsdUpload,
  uploadModalOpen,
  onCloseUploadModal,
  onConfirmUpload,
  uploadFiles,
  onUploadFilesChange,
  uploadNote,
  onUploadNoteChange,
  uploadProgress,
  isSubmittingUpload,
  deleteModalOpen,
  onCloseDeleteModal,
  onConfirmDelete,
  isDeleting,
}) => {
  const { t } = useTranslation()
  const selectedUploadFile = uploadFiles[0]

  return (
    <>
      {/* Assign Designer Modal */}
      <PopupModal
        open={assignModalOpen}
        title={t(isReassign ? 'portal.design.reassignDesigner' : 'portal.design.assignDesigner')}
        okText={t('portal.design.confirmAssignment')}
        okButtonProps={{ disabled: !canConfirmAssignment || assigneesError || isLoadingAssignees }}
        confirmLoading={isAssigning}
        onCancel={onCloseAssignModal}
        onOk={onConfirmAssign}
      >
        <div style={{ padding: '16px 0' }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            {t('portal.design.selectDesigner')}
          </Text>
          {assigneesError && (
            <FeedbackAlert
              type="error"
              title={t('portal.design.assigneesLoadFailed')}
              action={<Button onClick={retryAssignees}>{t('common.retry')}</Button>}
            />
          )}
          <Select
            style={{ width: '100%' }}
            placeholder={t('portal.design.selectDesigner')}
            aria-label={t('portal.design.selectDesigner')}
            value={selectedDesignerId}
            onChange={(val) => onSelectDesignerId(val)}
            loading={isLoadingAssignees}
            options={designerOptions}
          />
        </div>
      </PopupModal>

      {/* Reject Reason Modal */}
      <PopupModal
        open={rejectModalOpen}
        title={t('portal.design.psdDialogs.rejectTitle')}
        okText={t('portal.design.reject')}
        okButtonProps={{ danger: true, disabled: !rejectReason.trim() }}
        confirmLoading={isRejecting}
        onCancel={onCloseRejectModal}
        onOk={onConfirmReject}
      >
        <div style={{ padding: '16px 0' }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            {t('portal.design.rejectReason')}
          </Text>
          <Input.TextArea
            rows={4}
            aria-label={t('portal.design.rejectReason')}
            value={rejectReason}
            onChange={(e) => onRejectReasonChange(e.target.value)}
            placeholder={t('portal.design.psdDialogs.rejectReasonPlaceholder')}
          />
        </div>
      </PopupModal>

      {/* Reopen Modal */}
      <PopupModal
        open={reopenModalOpen}
        title={t('portal.design.psdDialogs.reopenTitle')}
        okText={t('portal.design.psdDialogs.reopen')}
        okButtonProps={{ danger: true, disabled: !reopenReason.trim() }}
        confirmLoading={isReopening}
        onCancel={onCloseReopenModal}
        onOk={onConfirmReopen}
      >
        <div style={{ padding: '16px 0' }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            {t('portal.design.psdDialogs.revisionReason')}
          </Text>
          <Input.TextArea
            rows={4}
            aria-label={t('portal.design.psdDialogs.revisionReason')}
            value={reopenReason}
            onChange={(e) => onReopenReasonChange(e.target.value)}
            placeholder={t('portal.design.psdDialogs.revisionReasonPlaceholder')}
          />
        </div>
      </PopupModal>

      {/* Upload Finished PSD Modal */}
      <PopupModal
        open={uploadModalOpen}
        title={t(
          directPsdUpload ? 'portal.design.directPsdUpload' : 'portal.design.finishedPsdUpload',
        )}
        okText={t(directPsdUpload ? 'portal.design.directPsdApply' : 'portal.design.submit')}
        okButtonProps={{ disabled: !selectedUploadFile?.originFileObj }}
        confirmLoading={isSubmittingUpload}
        onCancel={onCloseUploadModal}
        onOk={onConfirmUpload}
      >
        <div style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <FileUpload
              title={
                selectedUploadFile
                  ? t('portal.design.replaceSelectedFile', { name: selectedUploadFile.name })
                  : t('portal.design.finishedPsdUpload')
              }
              description={
                selectedUploadFile
                  ? t('portal.design.replaceSelectedFileHint')
                  : t('portal.design.finishedPsdUploadHint')
              }
              accept=".psd,.zip,.rar,.png,.jpg,.jpeg"
              fileList={uploadFiles}
              onChange={({ fileList }) => onUploadFilesChange(fileList)}
              onRemove={() => {
                onUploadFilesChange([])
                return false
              }}
              showUploadList={{ showRemoveIcon: true }}
              maxCount={1}
            />
            {isSubmittingUpload ? (
              <div style={{ marginTop: 12 }}>
                <Text type="secondary">{t('portal.design.uploadingFile')}</Text>
                <Progress
                  percent={uploadProgress}
                  status={uploadProgress < 100 ? 'active' : 'success'}
                  style={{ marginTop: 6 }}
                />
              </div>
            ) : null}
          </div>
          <div>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>
              {t('common.note')}
            </Text>
            <Input.TextArea
              rows={3}
              aria-label={t('common.note')}
              value={uploadNote}
              onChange={(e) => onUploadNoteChange(e.target.value)}
              placeholder={t('portal.design.psdDialogs.uploadNotePlaceholder')}
            />
          </div>
        </div>
      </PopupModal>

      {/* Delete Task Confirmation Modal */}
      <ConfirmDangerModal
        open={deleteModalOpen}
        title={t('portal.design.psdDialogs.deleteTitle')}
        description={t('portal.design.psdDialogs.deleteDescription')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={isDeleting}
        onConfirm={onConfirmDelete}
        onCancel={onCloseDeleteModal}
      />
    </>
  )
}
