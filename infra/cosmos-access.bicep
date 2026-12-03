param cosmosAccountName string
@allowed(['dev', 'prod'])
param environment string
param principalId string
resource account 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' existing = { name: cosmosAccountName }
// The code provisioning command creates this database before this template runs.
resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-11-15' existing = { parent: account, name: 'pint-${environment}' }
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
resource controlAccess 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(database.id, principalId, containerManager.id)
  scope: database
  properties: { principalId: principalId, principalType: 'ServicePrincipal', roleDefinitionId: containerManager.id }
}
resource dataAccess 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-11-15' = {
  parent: account
  name: guid(account.id, environment, principalId, 'data')
  properties: { principalId: principalId, roleDefinitionId: '${account.id}/sqlRoleDefinitions/00000000-0000-0000-0000-000000000002', scope: '${account.id}/dbs/pint-${environment}' }
}
