# Future legal modules

This directory reserves space for the team's legal criteria modules. Nothing here
evaluates a trade or encodes a legal conclusion.

For now, add a metadata descriptor to the registry in `../index.ts`. Its ID, title,
description, and `placeholder` status support discovery in the playground.

Before adding module content or execution, agree its structure with the team:
what evidence it accepts, which legal sources it represents, and what it returns.
The scaffold intentionally does not decide these questions or define an
`execute()` interface. The Core will eventually consume this registry.
