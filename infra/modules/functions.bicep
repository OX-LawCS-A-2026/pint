param environment string
param location string
param subnetId string
param hostStorageName string
param dataBlobEndpoint string
param dataTableEndpoint string
param insightsConnectionString string
param insightsId string
param cosmosAccountName string
param cosmosEndpoint string
var suffix = take(uniqueString(subscription().id, environment), 10)
resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-pint-${environment}'
  location: location
}
// Explicit dependencies in main ensure storage permissions exist before code deployment.
resource plan 'Microsoft.Web/serverfarms@2024-11-01' = {
  name: 'plan-pint-${environment}'
  location: location
  kind: 'functionapp'
  sku: { name: 'FC1', tier: 'FlexConsumption' }
  properties: { reserved: true }
}
resource hostStorage 'Microsoft.Storage/storageAccounts@2023-05-01' existing = { name: hostStorageName }
resource app 'Microsoft.Web/sites@2024-11-01' = {
  name: 'func-pint-${environment}-${suffix}'
  location: location
  kind: 'functionapp,linux'
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${identity.id}': {} } }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    publicNetworkAccess: 'Enabled' // Cloudflare reaches the keyed HTTP endpoint over HTTPS.
    virtualNetworkSubnetId: subnetId
    functionAppConfig: {
      runtime: { name: 'node', version: '22' }
      deployment: {
        storage: {
          type: 'blobContainer'
          value: '${hostStorage.properties.primaryEndpoints.blob}deployments'
          authentication: { type: 'UserAssignedIdentity', userAssignedIdentityResourceId: identity.id }
        }
      }
      scaleAndConcurrency: { instanceMemoryMB: 512, maximumInstanceCount: 10 }
    }
    siteConfig: {
      minTlsVersion: '1.2'
      scmMinTlsVersion: '1.2'
      ftpsState: 'Disabled'
      appSettings: [
        { name: 'AzureWebJobsStorage__credential', value: 'managedidentity' }
        { name: 'AzureWebJobsStorage__clientId', value: identity.properties.clientId }
        { name: 'AzureWebJobsStorage__blobServiceUri', value: hostStorage.properties.primaryEndpoints.blob }
        { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
        { name: 'AZURE_SUBSCRIPTION_ID', value: subscription().subscriptionId }
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: insightsConnectionString }
        { name: 'APPLICATIONINSIGHTS_AUTHENTICATION_STRING', value: 'ClientId=${identity.properties.clientId};Authorization=AAD' }
        { name: 'PINT_ENVIRONMENT', value: environment }
        { name: 'COSMOS_ENDPOINT', value: cosmosEndpoint }
        { name: 'COSMOS_ACCOUNT', value: cosmosAccountName }
        { name: 'BLOB_ENDPOINT', value: dataBlobEndpoint }
        { name: 'TABLE_ENDPOINT', value: dataTableEndpoint }
      ]
    }
  }
}
resource insights 'Microsoft.Insights/components@2020-02-02' existing = { name: last(split(insightsId, '/')) }
resource monitoringAccess 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(insightsId, identity.id, 'monitoring-publisher')
  scope: insights
  properties: { principalId: identity.properties.principalId, principalType: 'ServicePrincipal', roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '3913510d-42f4-4e42-8a64-420c390055eb') }
}
output name string = app.name
output origin string = 'https://${app.properties.defaultHostName}'
output principalId string = identity.properties.principalId
