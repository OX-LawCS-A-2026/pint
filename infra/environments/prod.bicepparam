using '../main.bicep'
param environment = 'prod'
param cosmosAccountName = readEnvironmentVariable('COSMOS_ACCOUNT')
param cosmosEndpoint = readEnvironmentVariable('COSMOS_ENDPOINT')
