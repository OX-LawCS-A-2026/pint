targetScope = 'subscription'
param location string = 'switzerlandnorth'
var config = loadJsonContent('./config.json')
resource shared 'Microsoft.Resources/resourceGroups@2024-03-01' = { name: config.sharedResourceGroup, location: location }
resource devGroup 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: config.environments.dev.resourceGroup
  location: location
}
resource prodGroup 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: config.environments.prod.resourceGroup
  location: location
}
// Manual bootstrap establishes both subnet IDs before Cosmos firewall validation.
// Keep these explicit: referencing outputs of a module loop scoped to a resource
// group loop can emit a copyIndex() outside its resource loop in ARM JSON.
module devNetwork './modules/network.bicep' = {
  name: 'network-dev'
  scope: devGroup
  params: {
    environment: 'dev'
    location: location
    addressPrefix: config.environments.dev.addressPrefix
    subnetPrefix: config.environments.dev.subnetPrefix
  }
}
module prodNetwork './modules/network.bicep' = {
  name: 'network-prod'
  scope: prodGroup
  params: {
    environment: 'prod'
    location: location
    addressPrefix: config.environments.prod.addressPrefix
    subnetPrefix: config.environments.prod.subnetPrefix
  }
}
module cosmos './modules/cosmos.bicep' = {
  name: 'cosmos-shared'
  scope: shared
  params: {
    location: location
    subnetIds: [devNetwork.outputs.subnetId, prodNetwork.outputs.subnetId]
  }
}
output cosmosAccountName string = cosmos.outputs.name
output cosmosEndpoint string = cosmos.outputs.endpoint
