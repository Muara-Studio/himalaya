// Tabler icons with the house defaults (18 px, stroke 1.75), like providea's components/tabler.tsx.
// Need another icon? Import it from "@tabler/icons-react" here and wrap it with t(). Never use emoji.
import type { ComponentType } from "react"
import {
  IconAlertTriangle, IconArrowRight, IconArrowUpRight, IconBook2, IconBrandTiktok, IconBuildingStore, IconCalendar, IconCheck,
  IconChevronDown, IconChevronLeft, IconChevronRight, IconCircleCheck, IconCircleDashed, IconCircleX, IconClipboardList, IconClock,
  IconCopy, IconDatabase, IconDeviceMobile, IconDownload, IconEye, IconFileText, IconFilter, IconFlag, IconHelpCircle, IconInbox,
  IconInfoCircle, IconLayoutDashboard, IconLink, IconListCheck, IconLock, IconMenu2, IconMountain, IconPackage, IconPercentage, IconPhoto,
  IconPlayerPlay, IconRefresh, IconReportAnalytics, IconSearch, IconSettings, IconShoppingBag, IconTarget, IconTrendingUp,
  IconTruck, IconUpload, IconUser, IconUsers, IconUsersGroup, IconVideo, IconX, IconCircleHalf2, IconFaceId, IconLoader2, IconWifiOff,
  IconQrcode, IconUserCheck, IconScale, IconExternalLink, IconHourglass, IconPlus,
} from "@tabler/icons-react"

export type IconProps = { size?: number; stroke?: number; className?: string; "aria-hidden"?: boolean; "aria-label"?: string }
export type IconType = ComponentType<IconProps>

const t = (Tabler: ComponentType<any>): IconType => {
  const Wrapped = ({ size = 18, stroke = 1.75, ...rest }: IconProps) => <Tabler size={size} stroke={stroke} aria-hidden={rest["aria-label"] ? undefined : true} {...rest} />
  return Wrapped
}

export const Alert = t(IconAlertTriangle)
export const ArrowRight = t(IconArrowRight)
export const ArrowUpRight = t(IconArrowUpRight)
export const Book = t(IconBook2)
export const TikTok = t(IconBrandTiktok)
export const Store = t(IconBuildingStore)
export const Calendar = t(IconCalendar)
export const Check = t(IconCheck)
export const ChevronDown = t(IconChevronDown)
export const ChevronLeft = t(IconChevronLeft)
export const ChevronRight = t(IconChevronRight)
export const CircleCheck = t(IconCircleCheck)
export const CircleDashed = t(IconCircleDashed)
export const CircleX = t(IconCircleX)
export const Clipboard = t(IconClipboardList)
export const Clock = t(IconClock)
export const Copy = t(IconCopy)
export const Database = t(IconDatabase)
export const Phone = t(IconDeviceMobile)
export const Download = t(IconDownload)
export const Eye = t(IconEye)
export const FileText = t(IconFileText)
export const Filter = t(IconFilter)
export const Flag = t(IconFlag)
export const Help = t(IconHelpCircle)
export const Inbox = t(IconInbox)
export const Info = t(IconInfoCircle)
export const Overview = t(IconLayoutDashboard)
export const LinkIcon = t(IconLink)
export const ListCheck = t(IconListCheck)
export const Lock = t(IconLock)
export const Menu = t(IconMenu2)
export const Mountain = t(IconMountain)
export const Package = t(IconPackage)
export const Percent = t(IconPercentage)
export const Photo = t(IconPhoto)
export const Play = t(IconPlayerPlay)
export const Refresh = t(IconRefresh)
export const Report = t(IconReportAnalytics)
export const Search = t(IconSearch)
export const Settings = t(IconSettings)
export const Bag = t(IconShoppingBag)
export const Target = t(IconTarget)
export const Trending = t(IconTrendingUp)
export const Truck = t(IconTruck)
export const Upload = t(IconUpload)
export const User = t(IconUser)
export const Users = t(IconUsers)
export const Community = t(IconUsersGroup)
export const Video = t(IconVideo)
export const X = t(IconX)
export const CircleHalf = t(IconCircleHalf2)
export const FaceScan = t(IconFaceId)
export const Loader = t(IconLoader2)
export const Offline = t(IconWifiOff)
export const QrCode = t(IconQrcode)
export const UserCheck = t(IconUserCheck)
export const Scale = t(IconScale)
export const External = t(IconExternalLink)
export const Hourglass = t(IconHourglass)
export const Plus = t(IconPlus)
