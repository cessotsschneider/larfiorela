'use client'

type DashboardCardProps = {
  title: string
  value: string
  unit?: string
  subtitle?: string
  icon?: React.ReactNode
  trend?: { value: number; label: string } | null
  className?: string
}

const DashboardCard = ({
  title,
  value,
  unit,
  subtitle,
  icon,
  trend,
  className = '',
}: DashboardCardProps) => {
  return (
    <div className={`bg-white rounded-xl shadow-sm border border-gray-100 p-5 ${className}`}>
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-sm font-medium text-gray-600">{title}</h2>
          {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
        {icon && <div className="p-2 bg-gray-50 rounded-lg text-primary">{icon}</div>}
      </div>
      <div className="mt-3 text-2xl font-bold text-secondary flex items-baseline gap-1">
        {value}
        {unit && <span className="text-base font-medium text-primary">{unit}</span>}
      </div>
      {trend && (
        <div className="mt-2 flex items-center gap-1">
          <span className={`text-xs font-medium ${trend.value >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {trend.value >= 0 ? '▲' : '▼'} {Math.abs(trend.value)}%
          </span>
          <span className="text-xs text-gray-500">{trend.label}</span>
        </div>
      )}
    </div>
  )
}

export default DashboardCard