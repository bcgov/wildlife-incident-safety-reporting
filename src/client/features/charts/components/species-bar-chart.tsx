import { TriangleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { ChartConfig } from '@/components/ui/chart'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipRow,
} from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { MAX_YEARS_FOR_MONTHLY } from '../lib/aggregations'
import type { TimeBucketRow } from '../types/chart-types'
import { BarTotalLabel } from './bar-total-label'

type SpeciesBarChartProps = {
  data: TimeBucketRow[]
  speciesKeys: string[]
  config: ChartConfig
  isLoading: boolean
  monthlyUnavailable: boolean
  toolbar?: ReactNode
}

export function SpeciesBarChart({
  data,
  speciesKeys,
  config,
  isLoading,
  monthlyUnavailable,
  toolbar,
}: SpeciesBarChartProps) {
  const chartHeight = 'clamp(280px, 30vh, 450px)'
  const lastSpeciesKey = speciesKeys.at(-1)
  const totalsByLabel = new Map(data.map((row) => [row.label, row.total]))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Incidents by Species</CardTitle>
        <CardDescription>
          Animals counted per bar, top 9 species shown, the rest grouped as
          Remaining
        </CardDescription>
        {toolbar && <CardAction>{toolbar}</CardAction>}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="w-full" style={{ height: chartHeight }} />
        ) : monthlyUnavailable ? (
          <div
            className="flex items-center justify-center"
            style={{ height: chartHeight }}
          >
            <Alert variant="warning" className="max-w-sm">
              <TriangleAlertIcon />
              <AlertTitle>Monthly view unavailable</AlertTitle>
              <AlertDescription>
                Select {MAX_YEARS_FOR_MONTHLY} or fewer years to use the monthly
                view
              </AlertDescription>
            </Alert>
          </div>
        ) : data.length === 0 ? (
          <p
            className="text-muted-foreground flex items-center justify-center text-center"
            style={{ height: chartHeight }}
          >
            No data available
          </p>
        ) : (
          <ChartContainer
            config={config}
            className="w-full"
            style={{ height: chartHeight }}
          >
            <BarChart
              data={data}
              margin={{ top: 24, right: 5, bottom: 5, left: 5 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                angle={-45}
                textAnchor="end"
                height={60}
                fontSize={12}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={50}
                fontSize={12}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(label) => (
                      <div className="grid gap-1.5">
                        {label}
                        <ChartTooltipRow
                          label="Total"
                          value={totalsByLabel.get(label)?.toLocaleString()}
                        />
                      </div>
                    )}
                  />
                }
              />
              {speciesKeys.map((species) => (
                <Bar
                  key={species}
                  dataKey={species}
                  stackId="species"
                  fill={config[species]?.color}
                  maxBarSize={80}
                >
                  {species === lastSpeciesKey && (
                    <LabelList dataKey="total" content={BarTotalLabel} />
                  )}
                </Bar>
              ))}
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
