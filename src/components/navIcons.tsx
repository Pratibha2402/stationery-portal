import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import OutboxOutlinedIcon from '@mui/icons-material/OutboxOutlined';
import ListAltOutlinedIcon from '@mui/icons-material/ListAltOutlined';
import GroupAddOutlinedIcon from '@mui/icons-material/GroupAddOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import StraightenOutlinedIcon from '@mui/icons-material/StraightenOutlined';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import AddCircleOutlinedIcon from '@mui/icons-material/AddCircleOutlined';
import type { NavItem } from '@/lib/nav';

export const NAV_ICONS: Record<NavItem['icon'], React.ReactNode> = {
  dashboard: <DashboardOutlinedIcon />,
  items: <Inventory2OutlinedIcon />,
  requests: <ReceiptLongOutlinedIcon />,
  newRequest: <AddCircleOutlinedIcon />,
  approvals: <FactCheckOutlinedIcon />,
  issue: <OutboxOutlinedIcon />,
  reports: <AssessmentOutlinedIcon />,
  allRequests: <ListAltOutlinedIcon />,
  approvers: <GroupAddOutlinedIcon />,
  emails: <MailOutlineIcon />,
  upload: <UploadFileOutlinedIcon />,
  units: <StraightenOutlinedIcon />,
  categories: <CategoryOutlinedIcon />,
  admins: <AdminPanelSettingsOutlinedIcon />,
};
