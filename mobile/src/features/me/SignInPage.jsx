import { Redirect } from 'expo-router'
import { useAuth } from '../../lib/auth'
import { Page, PageHeader } from '../../ui'
import AuthOptions from './AuthOptions'

export default function SignInPage() {
  const { isMember, isAnonymous } = useAuth()
  if (isMember) return <Redirect href="/me" />

  return (
    <Page>
      <PageHeader eyebrow="Account" title={isAnonymous ? 'Keep your reports' : 'Sign in'}>
        {isAnonymous
          ? 'Sign in to keep your reports and updates on any phone. Nothing changes about your privacy: your name and email are never shown.'
          : 'Use Google, Apple or an emailed link, no password needed. You can report without an account, but an account lets you confirm reports, walk surveys and earn volunteer hours.'}
      </PageHeader>
      <AuthOptions />
    </Page>
  )
}
