param environment string
param location string
resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: 'log-pint-${environment}'
  location: location
  properties: { retentionInDays: 30, sku: { name: 'PerGB2018' }, workspaceCapping: { dailyQuotaGb: json('0.1') } }
}
resource insights 'Microsoft.Insights/components@2020-02-02' = {
  name: 'appi-pint-${environment}'
  location: location
  kind: 'web'
  properties: { Application_Type: 'web', WorkspaceResourceId: logs.id, DisableLocalAuth: true, IngestionMode: 'LogAnalytics' }
}
output connectionString string = insights.properties.ConnectionString
output id string = insights.id
