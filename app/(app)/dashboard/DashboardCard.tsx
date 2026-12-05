'use client'

type DashboardCardProps = {
  title: string
  value: number | string
  unit: string
  className?: string
}

const DashboardCard = ({
  title,
  value,
  unit,
  className
}: DashboardCardProps) => {
  return (
    <div className={`bg-white rounded-lg shadow-sm p-6 ${className}`}>
      <h2 className="text-sm text-gray-600 font-medium">{title}</h2>
      <div className="text-3xl font-bold text-primary mt-2">{value} {unit}</div>
    </div>
  )
}

export default DashboardCard