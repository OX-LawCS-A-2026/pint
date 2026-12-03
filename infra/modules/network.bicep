param environment string
param location string
param addressPrefix string
param subnetPrefix string
resource network 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: 'vnet-pint-${environment}'
  location: location
  properties: {
    addressSpace: { addressPrefixes: [addressPrefix] }
    subnets: [{
      name: 'functions'
      properties: {
        addressPrefix: subnetPrefix
        delegations: [{ name: 'functions', properties: { serviceName: 'Microsoft.App/environments' } }]
        serviceEndpoints: [
          { service: 'Microsoft.Storage', locations: [location] }
          { service: 'Microsoft.AzureCosmosDB', locations: [location] }
        ]
      }
    }]
  }
}
output subnetId string = '${network.id}/subnets/functions'
