import { Trash2Icon } from 'lucide-react'
import { useNavigate } from 'react-router'

import { useDeletePatient } from '@/api/patients'
import type { Patient } from '@/api/types'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { fullName } from '@/lib/format'

export function DeletePatientButton({ patient }: { patient: Patient }) {
  const navigate = useNavigate()
  const deletePatient = useDeletePatient(patient.id)
  const name = fullName(patient)

  return (
    <div className="flex flex-col items-end gap-1">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" disabled={deletePatient.isPending}>
            <Trash2Icon aria-hidden />
            {deletePatient.isPending ? 'Deleting' : 'Delete'}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the patient, their allergies, and all of their notes. You
              can't undo this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                deletePatient.mutate(undefined, {
                  onSuccess: () => void navigate('/patients', { replace: true }),
                })
              }
            >
              Delete patient
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {deletePatient.isError && (
        <p className="text-destructive text-sm" role="alert">
          Couldn't delete: {deletePatient.error.message}
        </p>
      )}
    </div>
  )
}
