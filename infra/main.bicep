targetScope = 'subscription'
@allowed(['dev', 'prod'])
param environment string
param location string = 'switzerlandnorth'
param cosmosAccountName string
param cosmosEndpoint string
var config = loadJsonContent('./config.json')
var env = config.environments[environment]
var suffix = take(uniqueString(subscription().id, environment), 10)
resource group 'Microsoft.Resources/resourceGroups@2024-03-01' = { name: env.resourceGroup, location: location }
module network './modules/network.bicep' = {
  name: 'network-${environment}'
  scope: group
  params: { environment: environment, location: location, addressPrefix: env.addressPrefix, subnetPrefix: env.subnetPrefix }
}
module host './modules/storage.bicep' = {
  name: 'host-storage-${environment}'
  scope: group
  params: { name: 'stpinth${suffix}', location: location, subnetId: network.outputs.subnetId, deploymentContainer: 'deployments' }
}
module data './modules/storage.bicep' = {
  name: 'data-storage-${environment}'
  scope: group
  params: { name: 'stpintd${suffix}', location: location, subnetId: network.outputs.subnetId }
}
module monitoring './modules/monitoring.bicep' = {
  name: 'monitoring-${environment}'
  scope: group
  params: { environment: environment, location: location }
}
module functions './modules/functions.bicep' = {
  name: 'functions-${environment}'
  scope: group
  params: {
    environment: environment
    location: location
    subnetId: network.outputs.subnetId
    hostStorageName: host.outputs.name
    dataBlobEndpoint: data.outputs.blobEndpoint
    dataTableEndpoint: data.outputs.tableEndpoint
    insightsConnectionString: monitoring.outputs.connectionString
    insightsId: monitoring.outputs.id
    cosmosAccountName: cosmosAccountName
    cosmosEndpoint: cosmosEndpoint
  }
}
module hostAccess './modules/storage-access.bicep' = {
  name: 'host-access-${environment}'
  scope: group
  params: { storageAccountName: host.outputs.name, principalId: functions.outputs.principalId, host: true }
}
module dataAccess './modules/storage-access.bicep' = {
  name: 'data-access-${environment}'
  scope: group
  params: { storageAccountName: data.outputs.name, principalId: functions.outputs.principalId, host: false }
}
output functionName string = functions.outputs.name
output apiOrigin string = functions.outputs.origin
output principalId string = functions.outputs.principalId
output blobEndpoint string = data.outputs.blobEndpoint
output tableEndpoint string = data.outputs.tableEndpoint
