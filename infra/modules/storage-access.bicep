param storageAccountName string
param principalId string
param host bool
resource account 'Microsoft.Storage/storageAccounts@2023-05-01' existing = { name: storageAccountName }
var roles = host ? [
  'b7e6dc6d-f1e8-4753-8033-0f276bb0955b' // Blob Data Owner: host state and deployment package.
] : [
  'ba92f5b4-2d11-453d-a403-e96b0029c9fe' // Blob Data Contributor: includes container creation.
  '0a9a7e1f-b9d0-4cc4-a60d-0319b160aaa3' // Table Data Contributor.
]
resource assignments 'Microsoft.Authorization/roleAssignments@2022-04-01' = [for role in roles: {
  name: guid(account.id, principalId, role)
  scope: account
  properties: { principalId: principalId, principalType: 'ServicePrincipal', roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', role) }
}]
