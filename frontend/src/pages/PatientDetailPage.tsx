import { useParams } from 'react-router'

export function PatientDetailPage() {
  const { id } = useParams()
  return <h1 className="text-2xl font-semibold">Patient {id}</h1>
}
