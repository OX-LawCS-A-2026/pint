param location string
param subnetIds array
resource account 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' = {
  name: 'cosmos-pint-${take(uniqueString(subscription().id, 'pint'), 10)}'
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableFreeTier: true
    disableLocalAuth: true
    enableAutomaticFailover: false
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    locations: [{ locationName: location, failoverPriority: 0, isZoneRedundant: false }]
    publicNetworkAccess: 'Enabled'
    isVirtualNetworkFilterEnabled: true
    virtualNetworkRules: [for subnetId in subnetIds: { id: subnetId, ignoreMissingVNetServiceEndpoint: false }]
    ipRules: []
    capacity: { totalThroughputLimit: 1000 }
  }
}
output name string = account.name
output endpoint string = account.properties.documentEndpoint
