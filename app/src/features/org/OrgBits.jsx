import { Chip } from '../../ui'
import { CASE_STATES } from '../../lib/format'
import { STATE_CHIP } from './shared'

/** Vetting status of an organisation. */
export function OrgStatusChip({ status }) {
  if (status === 'verified')
    return (
      <Chip status="resolved" icon="check">
        Verified
      </Chip>
    )
  if (status === 'demo')
    return (
      <Chip status="sighting" icon="star">
        Demo
      </Chip>
    )
  if (status === 'rejected') return <Chip>Not approved</Chip>
  return (
    <Chip status="litter" icon="clock">
      Waiting for vetting
    </Chip>
  )
}

export function CaseStateChip({ state }) {
  return <Chip status={STATE_CHIP[state]}>{CASE_STATES[state] ?? state}</Chip>
}
