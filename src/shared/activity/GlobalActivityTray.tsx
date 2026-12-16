import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircleFilled,
  CloseCircleFilled,
  CloseOutlined,
  DownloadOutlined,
  DownOutlined,
  SyncOutlined,
  UpOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { Button } from 'antd'

import { type ActivityKind, type ActivityTask, useActivityStore } from './activityStore'
import styles from './GlobalActivityTray.module.scss'

function KindIcon({ kind, running }: { kind: ActivityKind; running: boolean }) {
  if (kind === 'export') return <DownloadOutlined aria-hidden="true" />
  if (kind === 'import') return <UploadOutlined aria-hidden="true" />
  return <SyncOutlined spin={running} aria-hidden="true" />
}

function ActivityRow({
  task,
  onNavigate,
  onDismiss,
}: {
  task: ActivityTask
  onNavigate: (to: string) => void
  onDismiss: (id: string) => void
}) {
  const { t } = useTranslation()
  const isRunning = task.status === 'running'
  const isDeterminate = isRunning && task.percent != null

  return (
    <div className={styles.row} data-status={task.status}>
      <div className={styles.rowTop}>
        <div className={styles.rowIdentity}>
          <span className={styles.kindBadge}>
            <KindIcon kind={task.kind} running={isRunning} />
          </span>
          <span className={styles.rowTitle} title={task.title}>
            {task.title}
          </span>
        </div>
        <div className={styles.rowStatus}>
          {task.status === 'done' ? (
            <span className={styles.doneBadge}>
              <CheckCircleFilled aria-hidden="true" />
              {t('activity.done')}
            </span>
          ) : task.status === 'error' ? (
            <span className={styles.errorBadge}>
              <CloseCircleFilled aria-hidden="true" />
              {t('activity.error')}
            </span>
          ) : isDeterminate ? (
            <span className={styles.percentLabel}>{task.percent}%</span>
          ) : (
            <span className={styles.runningLabel}>{t('activity.running')}</span>
          )}
          {!isRunning || task.dismissible ? (
            <Button
              type="text"
              size="small"
              className={styles.iconBtn}
              icon={<CloseOutlined aria-hidden="true" />}
              aria-label={t('activity.dismissTask', { title: task.title })}
              onClick={() => onDismiss(task.id)}
            />
          ) : null}
        </div>
      </div>

      <div
        className={styles.track}
        role="progressbar"
        aria-label={task.title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={
          task.status === 'done' ? 100 : isDeterminate ? (task.percent ?? 0) : undefined
        }
      >
        <div
          className={
            task.status === 'done'
              ? `${styles.fill} ${styles.fillDone}`
              : task.status === 'error'
                ? `${styles.fill} ${styles.fillError}`
                : isDeterminate
                  ? styles.fill
                  : `${styles.fill} ${styles.fillIndeterminate}`
          }
          style={
            task.status === 'done' || task.status === 'error'
              ? { width: '100%' }
              : isDeterminate
                ? { width: `${task.percent}%` }
                : undefined
          }
        />
      </div>

      <div className={styles.rowFooter}>
        <span
          className={task.status === 'error' ? styles.errorDetail : styles.detailText}
          title={task.detail}
        >
          {task.detail}
        </span>
        {task.status === 'error' && task.onRetry ? (
          <button
            type="button"
            className={styles.actionLink}
            onClick={() => {
              onDismiss(task.id)
              task.onRetry?.()
            }}
          >
            {t('activity.retry')}
          </button>
        ) : task.routeTo ? (
          <button
            type="button"
            className={styles.actionLink}
            onClick={() => onNavigate(task.routeTo!)}
          >
            {task.routeLabel || t('activity.viewDetails')}
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function GlobalActivityTray() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const tasks = useActivityStore((s) => s.tasks)
  const collapsed = useActivityStore((s) => s.collapsed)
  const setCollapsed = useActivityStore((s) => s.setCollapsed)
  const dismissTask = useActivityStore((s) => s.dismissTask)
  const clearCompleted = useActivityStore((s) => s.clearCompleted)

  if (tasks.length === 0) return null

  const runningCount = tasks.filter((task) => task.status === 'running').length
  const errorCount = tasks.filter((task) => task.status === 'error').length
  const hasFinished = tasks.some((task) => task.status !== 'running')

  const heading =
    runningCount > 0
      ? t('activity.processingCount', { count: runningCount })
      : errorCount > 0
        ? t('activity.errorCount', { count: errorCount })
        : t('activity.completedCount', { count: tasks.length })

  const dotTone = runningCount > 0 ? 'running' : errorCount > 0 ? 'error' : 'done'

  const handleClose = () => {
    if (runningCount > 0) {
      setCollapsed(true)
    } else {
      clearCompleted()
    }
  }

  return (
    <aside className={styles.tray} role="region" aria-label={t('activity.trayLabel')}>
      <div className={styles.header}>
        <div className={styles.headerTitleWrap}>
          <span className={styles.statusDot} data-tone={dotTone} aria-hidden="true" />
          <strong className={styles.headerTitle} aria-live="polite">
            {heading}
          </strong>
        </div>
        <div className={styles.headerActions}>
          {hasFinished ? (
            <button type="button" className={styles.clearBtn} onClick={clearCompleted}>
              {t('activity.clear')}
            </button>
          ) : null}
          <Button
            type="text"
            size="small"
            className={styles.iconBtn}
            icon={
              collapsed ? <UpOutlined aria-hidden="true" /> : <DownOutlined aria-hidden="true" />
            }
            aria-label={collapsed ? t('activity.expand') : t('activity.collapse')}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          />
          <Button
            type="text"
            size="small"
            className={styles.iconBtn}
            icon={<CloseOutlined aria-hidden="true" />}
            aria-label={t('common.close')}
            onClick={handleClose}
          />
        </div>
      </div>

      {!collapsed ? (
        <div className={styles.list}>
          {tasks.map((task) => (
            <ActivityRow
              key={task.id}
              task={task}
              onNavigate={(to) => navigate(to)}
              onDismiss={dismissTask}
            />
          ))}
        </div>
      ) : null}
    </aside>
  )
}
