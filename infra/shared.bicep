targetScope = 'subscription'
param location string = 'switzerlandnorth'
var config = loadJsonContent('./config.json')
resource shared 'Microsoft.Resources/resourceGroups@2024-03-01' = { name: config.sharedResourceGroup, location: location }
resource groups 'Microsoft.Resources/resourceGroups@2024-03-01' = [for environment in ['dev', 'prod']: { name: config.environments[environment].resourceGroup, location: location }]
// Manual bootstrap establishes both subnet IDs before Cosmos firewall validation.
module networks './modules/network.bicep' = [for (environment, index) in ['dev', 'prod']: {
  name: 'network-${environment}'
  scope: groups[index]
  params: { environment: environment, location: location, addressPrefix: config.environments[environment].addressPrefix, subnetPrefix: config.environments[environment].subnetPrefix }
}]
module cosmos './modules/cosmos.bicep' = {
  name: 'cosmos-shared'
  scope: shared
  params: { location: location, subnetIds: [networks[0].outputs.subnetId, networks[1].outputs.subnetId] }
}
output cosmosAccountName string = cosmos.outputs.name
output cosmosEndpoint string = cosmos.outputs.endpoint
