// Run by the manual setup identity (Owner / User Access Administrator).
// CI can assign this role but deliberately cannot create or modify definitions.
resource containerManager 'Microsoft.Authorization/roleDefinitions@2022-04-01' = {
  name: guid(resourceGroup().id, 'pint-container-manager')
  properties: {
    roleName: 'Pint Cosmos container provisioner'
    description: 'Create/read containers in the assigned environment database; no keys, database deletion or throughput changes.'
    type: 'CustomRole'
    assignableScopes: [resourceGroup().id]
    permissions: [{ actions: [
      'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/read'
      'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers/read'
      'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers/write'
    ], notActions: [] }]
  }
}
output containerManagerRoleId string = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', containerManager.name)
