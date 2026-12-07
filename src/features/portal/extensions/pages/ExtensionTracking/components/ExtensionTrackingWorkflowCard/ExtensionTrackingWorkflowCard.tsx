import { CarOutlined, GlobalOutlined, SyncOutlined } from '@ant-design/icons'

import { SectionCard } from '@/shared/ui'

import styles from './ExtensionTrackingWorkflowCard.module.scss'
import { useExtensionTrackingWorkflowCard } from './useExtensionTrackingWorkflowCard'

const stepIcons = {
  receive: CarOutlined,
  sync: SyncOutlined,
  verify: GlobalOutlined,
}

export const ExtensionTrackingWorkflowCard = () => {
  const [values] = useExtensionTrackingWorkflowCard()
  const { title, steps } = values

  return (
    <SectionCard title={title}>
      <div className={styles.instructionSteps}>
        {steps.map((step, index) => {
          const Icon = stepIcons[step.id]

          return (
            <div className={styles.stepBox} key={step.id}>
              <div className={styles.stepTitle}>
                <Icon /> {index + 1}. {step.title}
              </div>
              <div className={styles.stepDesc}>{step.description}</div>
            </div>
          )
        })}
      </div>
    </SectionCard>
  )
}
