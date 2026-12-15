// gql(): runs a GraphQL operation against the in-browser schema. Hooks: useGql() for queries, useGqlMutation() for mutations.
import { graphql } from "graphql"
import { QueryClient, useMutation, useQuery, type UseQueryOptions } from "@tanstack/react-query"
import { getCreatorId, getRole, roleInfo } from "@/app/role"
import { getDb } from "@/store/store"
import { rootValue, type GqlContext } from "./resolvers"
import { schema } from "./schema"

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, retry: false, refetchOnWindowFocus: false }, mutations: { retry: false } },
})

function context(): GqlContext {
  const role = getRole()
  if (role === "CREATOR") {
    const id = getCreatorId()
    const me = id ? getDb().affiliates.find((a) => a.id === id) : undefined
    return { role, actor: me ? `@${me.handle}` : "Creator" }
  }
  return { role, actor: roleInfo(role).actor }
}

export class GqlError extends Error {}

/** Runs one operation. Throws GqlError with the first error message. */
export async function gql<T = any>(source: string, variables?: Record<string, unknown>): Promise<T> {
  const result = await graphql({ schema, source, rootValue, contextValue: context(), variableValues: variables })
  if (result.errors?.length) throw new GqlError(result.errors[0].message)
  // Plain JSON, so React Query and components never hold store objects.
  return JSON.parse(JSON.stringify(result.data)) as T
}

/** Query hook. The cache key is the query text plus variables. Every mutation refreshes all queries. */
export function useGql<T = any>(source: string, variables?: Record<string, unknown>, options?: Omit<UseQueryOptions<T>, "queryKey" | "queryFn">) {
  return useQuery<T>({ queryKey: ["gql", source, variables ?? {}], queryFn: () => gql<T>(source, variables), ...options })
}

/** Mutation hook. After success it invalidates every query, so all screens show the new store state. */
export function useGqlMutation<T = any, V extends Record<string, unknown> = Record<string, unknown>>(source: string) {
  return useMutation<T, Error, V>({
    mutationFn: (variables) => gql<T>(source, variables),
    onSuccess: () => queryClient.invalidateQueries(),
  })
}
