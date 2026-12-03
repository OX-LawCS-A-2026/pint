param cosmosAccountName string
@allowed(['dev', 'prod'])
param environment string
param principalId string
resource account 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' existing = { name: cosmosAccountName }
// The code provisioning command creates this database before this template runs.
resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-11-15' existing = { parent: account, name: 'pint-${environment}' }
// Provisioned once by setup-azure.mjs; release identities only assign it.
resource containerManager 'Microsoft.Authorization/roleDefinitions@2022-04-01' existing = {
  name: guid(resourceGroup().id, 'pint-container-manager')
}
resource controlAccess 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(database.id, principalId, containerManager.id)
  scope: database
  properties: { principalId: principalId, principalType: 'ServicePrincipal', roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', containerManager.name) }
}
resource dataAccess 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-11-15' = {
  parent: account
  name: guid(account.id, environment, principalId, 'data')
  properties: { principalId: principalId, roleDefinitionId: '${account.id}/sqlRoleDefinitions/00000000-0000-0000-0000-000000000002', scope: '${account.id}/dbs/pint-${environment}' }
}
