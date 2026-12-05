'use client'

type DashboardCardProps = {
  title: string
  value: number | string
  unit?: string
  className?: string
}

const DashboardCard = ({
  title,
  value,
  unit,
  className = '',
}: DashboardCardProps) => {
  return (
    <div className={`bg-white rounded-lg shadow-sm border border-gray-100 p-6 ${className}`}>
      <h2 className="text-sm text-gray-600 font-medium">{title}</h2>
      <div className="text-2xl font-bold text-secondary mt-2">
        {value}
        {unit ? <span className="text-base font-medium text-primary ml-1">{unit}</span> : null}
      </div>
    </div>
  )
}

export default DashboardCard
