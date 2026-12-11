export const orderStatuses = {
  unpaid: '待付款',
  pending: '待接单',
  accepted: '已接单',
  serving: '服务中',
  completed: '已结单',
  cancelled: '已取消',
};

export const nextOrderStatuses = {
  unpaid: ['pending', 'cancelled'],
  pending: ['serving', 'cancelled'],
  accepted: ['serving', 'cancelled'],
  serving: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export const feedbackStatuses = { new: '待处理', working: '处理中', resolved: '已回复' };

export function memberCanServe(member, service, style) {
  return member.available && (member.categoryIds.includes(service?.categoryId) || style === 'reference' && !member.categoryIds.length);
}
