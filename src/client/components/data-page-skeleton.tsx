import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody } from '@/components/ui/table'
import {
  type ColumnConfig,
  TableRowsSkeleton,
} from '@/components/ui/table-skeleton'
import { useShowLoading } from '@/hooks/use-min-loading'

const STAT_CARDS = ['total', 'top', 'unique']

const TABLE_COLUMNS: ColumnConfig[] = [
  { width: 'w-24' },
  { width: 'w-10' },
  { width: 'w-20' },
  { width: 'w-8' },
  { width: 'w-14' },
  { width: 'w-14' },
  { width: 'w-14' },
  { width: 'w-24' },
  { width: 'w-20' },
  { width: 'w-7' },
]

export function DataPageSkeleton() {
  const showSkeleton = useShowLoading(true)
  if (!showSkeleton) return null

  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-6">
      <div className="flex gap-1">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {STAT_CARDS.map((card) => (
          <Card key={card} size="sm">
            <CardHeader>
              <Skeleton className="h-5 w-28" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-24" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-5 w-72" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[clamp(280px,30vh,450px)] w-full" />
        </CardContent>
      </Card>
      <Card className="gap-0 overflow-hidden py-0">
        <div className="border-b px-4 py-3">
          <Skeleton className="h-8 w-[200px] lg:w-[280px]" />
        </div>
        <Table>
          <TableBody>
            <TableRowsSkeleton rows={20} columns={TABLE_COLUMNS} />
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}
