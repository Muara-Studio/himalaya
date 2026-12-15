import { Link } from "@tanstack/react-router"
import { EmptyState, buttonClass } from "@/components/ui"
import { Help } from "@/components/icons"

export function NotFound() {
  return <EmptyState icon={Help} title="This page does not exist" text="The link may be old. Go back to the overview.">
    <Link to="/" className={buttonClass("primary")}>Go to Overview</Link>
  </EmptyState>
}
