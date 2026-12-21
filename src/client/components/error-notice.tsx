import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

interface ErrorNoticeProps {
  title: string
  description: string
  actionLabel: string
  onAction: () => void
}

export function ErrorNotice({
  title,
  description,
  actionLabel,
  onAction,
}: ErrorNoticeProps) {
  return (
    <div className="flex h-full flex-1 items-center justify-center p-6">
      <Card role="alert" className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
