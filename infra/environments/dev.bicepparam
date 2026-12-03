using '../main.bicep'
param environment = 'dev'
param cosmosAccountName = readEnvironmentVariable('COSMOS_ACCOUNT')
param cosmosEndpoint = readEnvironmentVariable('COSMOS_ENDPOINT')
