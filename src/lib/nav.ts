import type { Role } from './auth';

/** Only list modules that are built. Add a line here when a new module ships. */
export type NavItem = {
  label: string;
  href: string;
  icon: 'dashboard' | 'requests' | 'newRequest' | 'approvals' | 'allRequests' | 'issue' | 'reports' | 'approvers' | 'emails' | 'items' | 'upload' | 'units' | 'categories' | 'admins';
  description: string;       // shown on the dashboard card
  roles: Role[];            // visible when the user has ANY of these
  group: 'Main' | 'Admin';
};

export const NAV: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: 'dashboard', description: 'Overview', roles: ['USER'], group: 'Main' },
  { label: 'New request', href: '/requests/new', icon: 'newRequest', description: 'Raise a new stationery request', roles: ['USER'], group: 'Main' },
  { label: 'My requests', href: '/requests', icon: 'requests', description: 'Track your stationery requests', roles: ['USER'], group: 'Main' },
  { label: 'Approvals', href: '/approvals', icon: 'approvals', description: 'Requests waiting for your approval, and your past decisions', roles: ['HOD'], group: 'Main' },
  { label: 'Issue queue', href: '/admin/issue', icon: 'issue', description: 'Approved requests waiting for you to issue stock', roles: ['ADMIN'], group: 'Admin' },
  { label: 'Reports', href: '/admin/reports', icon: 'reports', description: 'Requests, item-wise issues, department-wise, stock and PO reports with Excel download', roles: ['ADMIN'], group: 'Admin' },
  { label: 'All requests', href: '/admin/requests', icon: 'allRequests', description: 'Every request, plus those that need your attention', roles: ['ADMIN'], group: 'Admin' },
  { label: 'Items', href: '/admin/items', icon: 'items', description: 'Stationery items, stock by PO, images and history', roles: ['ADMIN'], group: 'Admin' },
  { label: 'Bulk upload', href: '/admin/upload', icon: 'upload', description: 'Add many items and stock at once from Excel', roles: ['ADMIN'], group: 'Admin' },
  { label: 'Categories', href: '/admin/categories', icon: 'categories', description: 'Item groups and code prefixes (PEN, PAP …)', roles: ['ADMIN'], group: 'Admin' },
  { label: 'Units', href: '/admin/units', icon: 'units', description: 'Units of measure: Nos, Ream, Box …', roles: ['ADMIN'], group: 'Admin' },
  { label: 'Dept approvers', href: '/admin/approvers', icon: 'approvers', description: 'Extra HOD approvers for departments without one', roles: ['ADMIN'], group: 'Admin' },
  { label: 'Email log', href: '/admin/emails', icon: 'emails', description: 'Notification e-mails sent by the portal', roles: ['ADMIN'], group: 'Admin' },
  { label: 'Admin users', href: '/admin/admins', icon: 'admins', description: 'Who can administer the portal', roles: ['ADMIN'], group: 'Admin' },
];
