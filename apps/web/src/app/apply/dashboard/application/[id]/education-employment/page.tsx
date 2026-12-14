'use client'

import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { useApplicationDetailScope } from '../../../../../_study-work/state/ApplicationDetailScope'
import { useStudyWork } from '../../../../../_study-work/state/StudyWorkContext'
import { StepApplicationDetails } from '../../../../../_study-work/components/wizard/StepApplicationDetails'
import { StepEducationWork } from '../../../../../_study-work/components/wizard/StepEducationWork'
import { Button } from '../../../../../_study-work/components/FormControls'
import { validateApplicationDetailsStep } from '../../../../../_study-work/lib/wizardValidation'
import type { Application } from '../../../../../_study-work/types'
import type { Errors } from '../../../../../_study-work/lib/validation'

export default function EducationEmploymentTab() {
  const { application, refresh } = useApplicationDetailScope()
  const { saveDraft } = useStudyWork()
  const [draft, setDraft] = useState<Application | null>(application)
  const [errors, setErrors] = useState<Errors>({})
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)

  // Re-seed the editable draft whenever a fresh application arrives.
  const [seededFrom, setSeededFrom] = useState(application)
  if (application !== seededFrom) {
    setSeededFrom(application)
    setDraft(application)
  }

  if (!draft) return null

  function updateDraft(patch: Partial<Application>) {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev))
    setSaved(false)
    setSaveError('')
  }

  async function handleSave() {
    if (!draft) return
    const stepErrors = validateApplicationDetailsStep(draft)
    setErrors(stepErrors)
    if (Object.keys(stepErrors).length > 0) return
    setSaving(true)
    setSaveError('')
    try {
      await saveDraft(draft.id, draft)
      await refresh()
      setSaved(true)
    } catch (error) {
      console.error('[study-work] failed to save application details', error)
      setSaveError("We couldn't save your changes. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <StepApplicationDetails application={draft} onChange={updateDraft} errors={errors} />
      <StepEducationWork application={draft} onChange={updateDraft} />
      <div className="flex items-center gap-3">
        <Button type="button" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</Button>
        {saved && <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400"><CheckCircle2 size={15} /> Saved</span>}
      </div>
      {saveError && <p className="text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">{saveError}</p>}
    </div>
  )
}
