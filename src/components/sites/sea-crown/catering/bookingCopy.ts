import type { Dish, Localized } from '../../../../api/menu/types'
import type { Language } from '../siteData'

/** Pre-ordered dishes: dish id → quantity. */
export type Cart = Record<string, number>

export interface PartySet {
  id: string
  imageUrl: string
  badge: Localized
  name: Localized
  guestsLabel: Localized
  guestRange: [min: number, max: number]
  description: Localized
  items: Cart
}

// No party-set endpoint exists; individual dishes come from the server catalog.
export const PARTY_SETS: PartySet[] = []

export function cartTotal(cart: Cart, dishes: Dish[]) {
  return dishes.reduce((sum, dish) => sum + (cart[dish.id] ?? 0) * dish.price, 0)
}

export function cartCount(cart: Cart) {
  return Object.keys(cart).length
}

/**
 * Estimates how many people the current food dishes in the cart can serve.
 */
export function cartGuestCoverage(cart: Cart, dishes: Dish[]): [number, number] {
  let minTotal = 0
  let maxTotal = 0
  for (const dish of dishes) {
    const qty = cart[dish.id]
    if (!qty || !dish.serves) continue
    minTotal += dish.serves[0] * qty
    maxTotal += dish.serves[1] * qty
  }
  // A typical party guest eats across ~2.5 shared dishes.
  return [Math.max(0, Math.round(minTotal / 2.2)), Math.max(0, Math.round(maxTotal / 2))]
}

export function isSetApplied(cart: Cart, setItems: Cart) {
  const entries = Object.entries(setItems)
  return entries.length > 0 && entries.every(([id, qty]) => (cart[id] ?? 0) >= qty)
}

const money = {
  vi: new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }),
  en: new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }),
}
export const formatMoney = (value: number, language: Language) => money[language].format(value)

export const BOOKING_COPY = {
  vi: {
    eyebrow: 'Đặt món trước',
    menuTitle: 'Chọn món cho bàn tiệc',
    menuIntro:
      'Chọn nhanh gói thực đơn gợi ý hoặc tự chọn từng món để bếp chuẩn bị chu đáo trước khi bạn đến.',
    setsEyebrow: 'Gợi ý nhanh theo quy mô bàn',
    setsTitle: 'Combo bàn tiệc gợi ý',
    setDishCount: (n: number) => `${n} món`,
    moreDishes: (n: number) => `+ ${n} món khác · Xem chi tiết`,
    viewSetDetails: 'Xem chi tiết',
    applySet: 'Áp dụng combo này',
    appliedSet: 'Đã áp dụng',
    perGuest: (amount: string) => `~${amount} / khách`,
    setIncludes: 'Danh sách món trong combo',
    close: 'Đóng',
    food: 'Món ăn',
    drinks: 'Đồ uống',
    all: 'Tất cả',
    searchPlaceholder: 'Tìm nhanh cua, tôm hùm, lẩu, bia…',
    clearSearch: 'Xóa tìm kiếm',
    noSearchMatch: 'Không tìm thấy món phù hợp với từ khóa của bạn.',
    viewDetails: 'Xem chi tiết',
    add: 'Thêm món',
    remove: 'Bớt',
    soldOut: 'Tạm hết',
    serves: (min: number, max: number) => (min === max ? `${min} người` : `${min}–${max} người`),
    selected: (n: number) => `${n} món đã chọn`,
    estimate: 'Tạm tính',
    toBooking: 'Tiếp tục đặt bàn',
    loading: 'Đang tải thực đơn…',
    error: 'Không tải được thực đơn.',
    retry: 'Thử lại',

    bookingEyebrow: 'Đặt bàn & Không gian',
    bookingTitle: 'Giữ bàn cho bữa tiệc của bạn',
    bookingIntro:
      'Chọn ngày giờ, số lượng khách và không gian ngồi yêu thích. Nhà hàng sẽ liên hệ xác nhận vị trí bàn cùng thực đơn đặt trước.',
    bookingNote: 'Đoàn từ 20 khách hoặc phòng VIP riêng vui lòng đặt trước ít nhất 24 giờ.',
    largeGroupNotice: (guests: number, hours: number) =>
      `Đoàn từ ${guests} khách cần đặt trước ít nhất ${hours} giờ, vui lòng chọn ngày khác.`,
    date: 'Ngày dùng tiệc',
    time: 'Khung giờ đến',
    lunchSession: (range: string) => `Ca trưa (${range})`,
    dinnerSession: (range: string) => `Ca tối (${range})`,
    noSlots: 'Hôm nay đã hết giờ nhận đặt bàn trực tuyến, vui lòng chọn ngày khác.',
    bookingWindow: (lastDate: string) => `Nhận đặt bàn đến hết ngày ${lastDate}.`,
    closedDay: (date: string, reason: string) =>
      `Nhà hàng nghỉ ngày ${date}${reason ? ` (${reason})` : ''}, vui lòng chọn ngày khác.`,
    weeklyOff: (isoDay: number) =>
      `Nhà hàng nghỉ vào ${['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'][isoDay - 1]} hằng tuần, vui lòng chọn ngày khác.`,
    beyondWindow: (lastDate: string) =>
      `Nhà hàng chỉ nhận đặt bàn đến hết ngày ${lastDate}, vui lòng chọn ngày sớm hơn.`,
    guests: 'Số lượng khách',
    guestUnit: 'khách',
    fewer: 'Bớt một khách',
    more: 'Thêm một khách',
    area: 'Không gian chỗ ngồi',
    noAreaPreference: 'Không yêu cầu khu',
    noAreaHint: 'Lễ tân sẽ xếp bàn ở khu còn chỗ.',
    areaFull: 'Đã kín',
    areaTooSmall: 'Không đủ chỗ',
    areaTooSmallPicked: (capacity: number, guests: number) =>
      `Khu này chỉ chứa tối đa ${capacity} khách, không đủ cho ${guests} khách. Hãy chọn khu khác hoặc "Không yêu cầu khu".`,
    areaCapacity: (tables: number, seats: number) => `${tables} bàn · tối đa ${seats} khách`,
    viewArea: 'Xem ảnh khu →',
    zoneViewTitle: 'Không gian',
    zoneViewHint:
      'Bấm vào một bàn để xem gần, hoặc bấm các nút để đổi góc nhìn. Bàn ghế dựng theo số bàn thực tế của khu.',
    zoneViewTable: (code: string | undefined, seats: number) =>
      `${code ? `Bàn ${code}` : 'Bàn'} · ${seats} chỗ`,
    zoneViewRotate: 'Tự xoay',
    zoneViewTime: 'Thời điểm',
    zoneViewFull: 'Xem toàn màn hình',
    zoneViewExitFull: 'Thoát toàn màn hình',
    zoneViewDay: '☀ Ban ngày',
    zoneViewNight: '☾ Buổi tối',
    zoneViewClose: 'Đóng',
    zoneViewLoading: 'Đang dựng không gian 3D…',
    zoneLoadOpening: 'Bạn cua đang mở cửa khu…',
    zoneLoadSteps: {
      textures: 'Bạn cua đang lát sàn, đánh bóng gỗ óc chó…',
      furniture: 'Bạn cua đang kê bàn ghế theo sơ đồ…',
      garden: 'Bạn cua đang tưới cây, treo đèn…',
      lights: 'Bạn cua đang thắp nến, sắp xong rồi!',
    },
    zoneViewUnsupported: 'Trình duyệt không hỗ trợ xem 3D (WebGL).',
    areaFullPicked: 'Khu này đã kín chỗ vào giờ đã chọn. Hãy chọn khu khác hoặc đổi giờ.',
    restaurantFull: 'Nhà hàng đã kín chỗ vào giờ này cho số khách đã chọn. Hãy chọn giờ khác.',
    depositPolicy: (rate: number) =>
      `Tôi đã đọc và đồng ý: tiền cọc (${rate}% tiền món đặt trước) không được hoàn lại dù hủy hoặc không đến.`,
    depositPolicyNeeded: 'Vui lòng đồng ý chính sách không hoàn cọc để tiếp tục.',
    depositNotice: (rate: number) =>
      `Đặt món trước cần cọc ${rate}% tiền món. Lễ tân duyệt xong sẽ gửi link thanh toán payOS qua email. Tiền cọc không hoàn lại.`,
    step1: 'Thời gian & Không gian tiệc',
    step2: 'Thông tin người đặt & Thực đơn',
    name: 'Họ và tên người đặt',
    namePlaceholder: 'VD: Nguyễn Văn An',
    phone: 'Số điện thoại liên hệ',
    phonePlaceholder: 'VD: 0901 234 567',
    email: 'Email nhận phản hồi',
    emailNeeded: 'Vui lòng nhập email để nhà hàng gửi phản hồi về lịch đặt.',
    emailPlaceholder: 'you@example.com',
    note: 'Ghi chú & yêu cầu đặc biệt',
    notePlaceholder: 'Dị ứng thực phẩm, ghế trẻ em, yêu cầu trang trí sinh nhật, xuất hóa đơn VAT…',
    preorder: 'Thực đơn đặt trước',
    noPreorder: 'Bạn chưa chọn món đặt trước. Bạn có thể gọi món trực tiếp tại bàn hoặc',
    pickDishes: 'chọn món ở phía trên',
    coverageGood: (min: number, max: number) =>
      `Định lượng món ăn hiện tại phù hợp cho khoảng ${min}–${max} khách.`,
    coverageLow: (guests: number) =>
      `Định lượng món hiện tại hơi ít so với bàn ${guests} khách — bạn có thể chọn thêm món dùng chung.`,
    estimatePerGuest: 'Trung bình mỗi khách',
    estimateNote: 'Giá tạm tính chưa gồm phụ thu dịch vụ.',
    clearCart: 'Xóa tất cả món',
    submit: 'Hoàn tất yêu cầu đặt tiệc',
    submitting: 'Đang gửi yêu cầu…',
    failed: 'Chưa gửi được yêu cầu. Vui lòng kiểm tra lại thông tin liên hệ và khung giờ.',
    requiredHint: 'Các mục đánh dấu * là thông tin bắt buộc.',

    doneBadge: 'Phiếu Xác Nhận Đặt Tiệc',
    doneTitle: 'Đã ghi nhận yêu cầu đặt bàn!',
    doneText: 'Yêu cầu đặt bàn của quý khách đã được gửi tới nhà hàng.',
    doneReplyEmail: 'Phản hồi qua email',
    doneReplyTime: 'Thời gian phản hồi',
    doneDeposit: 'Gửi kèm email',
    doneDepositValue: (amount: string) => `Mã QR đặt cọc ${amount}`,
    doneThanks: 'Xin chân thành cảm ơn quý khách!',
    doneHotline: 'Mọi thắc mắc xin vui lòng liên hệ hotline',
    doneContactFallback: 'Mọi thắc mắc xin vui lòng liên hệ nhà hàng',
    doneEmailFallback: 'Mọi thắc mắc xin vui lòng gửi email tới nhà hàng:',
    replySoon: 'trong khoảng 30 phút',
    replyBy: (time: string, date: string) => `trước ${time} ngày ${date}`,
    bookingCodeLabel: 'Mã đặt bàn của bạn',
    copyCode: 'Sao chép mã',
    copiedCode: 'Đã sao chép!',
    doneContact: 'Người đặt',
    doneAgain: 'Tạo yêu cầu đặt bàn mới',
    draftRestored: 'Đã điền lại thông tin bạn nhập lần trước.',
    draftUnpaid:
      'Lần thanh toán cọc trước chưa thành công. Thông tin đã được điền lại, bấm “Hoàn tất yêu cầu đặt tiệc” để thanh toán tiếp; lịch cũ chưa cọc sẽ được hủy.',
    draftKeptUntil: (until: string) => `Thông tin được lưu trên máy này đến ${until}.`,
    draftForget: 'Xóa thông tin đã lưu',
    depositDropped:
      'Lịch trước đã bị hủy vì chưa nhận được cọc. Thông tin vẫn được giữ nguyên, bạn có thể gửi lại để thanh toán.',
    onlineClosed:
      'Hệ thống đang tạm ngừng nhận đặt bàn trực tuyến. Vui lòng liên hệ trực tiếp qua số hotline.',
    duplicateTitle: 'Bạn đã có lịch đặt trùng giờ',
    duplicateText:
      'Số điện thoại này đã có một lịch đặt trùng khung giờ bạn chọn. Mỗi số điện thoại chỉ được đặt một lịch trong cùng khung giờ.',
    duplicateRule: 'Mỗi số điện thoại chỉ đặt 1 lịch trong cùng khung giờ.',
    duplicateExisting: 'Lịch bạn đã đặt',
    duplicateTimeLabel: 'Giờ',
    duplicateDateLabel: 'Ngày',
    duplicateView: 'Xem và đổi lịch đã đặt',
    duplicateBack: 'Chọn khung giờ khác',
    changeCodeTitle: 'Xác thực bằng mã OTP',
    changeCodeIntro: 'Để bảo vệ lịch của bạn, mã OTP sẽ được gửi về email đã dùng khi đặt lịch.',
    changeCodeLabel: 'Mã OTP 6 số',
    changeCodeSend: 'Nhận OTP',
    changeCodeSending: 'Đang gửi…',
    changeCodeResend: (seconds: number) => `Gửi lại sau ${seconds}s`,
    changeCodeHint: 'Bấm “Nhận OTP”, rồi nhập 6 số trong email.',
    changeCodeCheckEmail: (email: string) =>
      `Kiểm tra email của bạn (${email}). Mã có hiệu lực 10 phút.`,
    changeCodeChecking: 'Đang kiểm tra mã…',
    changeCodeFailed: 'Chưa xác thực được. Vui lòng thử lại.',
    changeCodeBack: 'Quay lại',
    editingBanner: (code: string) => `Bạn đang sửa lịch ${code}.`,
    editingPaidRule:
      'Lịch đã cọc chỉ đổi được giờ trong cùng ngày, số khách, ghi chú, tên và email.',
    editingConfirmedRule: 'Lịch đã xác nhận không đổi được món đặt trước.',
    editingCancel: 'Hủy sửa',
    editingSubmit: 'Lưu thay đổi',
    editingSaving: 'Đang lưu…',
    editingDoneTitle: 'Đã lưu thay đổi',
    editingDoneText: (code: string) =>
      `Lịch ${code} đã được cập nhật. Nhà hàng sẽ nhận được thông báo và email xác nhận đã gửi cho bạn.`,
  },
  en: {
    eyebrow: 'Pre-order Menu',
    menuTitle: 'Curate dishes for your table',
    menuIntro:
      'Start with a curated party set or hand-pick dishes and quantities so our kitchen is ready when you arrive.',
    setsEyebrow: 'Quick sets by party size',
    setsTitle: 'Curated Party Set Menus',
    setDishCount: (n: number) => `${n} ${n === 1 ? 'dish' : 'dishes'}`,
    moreDishes: (n: number) => `+ ${n} more · View details`,
    viewSetDetails: 'View details',
    applySet: 'Apply this set',
    appliedSet: 'Applied',
    perGuest: (amount: string) => `~${amount} / guest`,
    setIncludes: 'Dishes in this set',
    close: 'Close',
    food: 'Food',
    drinks: 'Drinks',
    all: 'All',
    searchPlaceholder: 'Search king crab, lobster, hotpot, beer…',
    clearSearch: 'Clear search',
    noSearchMatch: 'No dishes match your search query.',
    viewDetails: 'View details',
    add: 'Add dish',
    remove: 'Less',
    soldOut: 'Sold out',
    serves: (min: number, max: number) => (min === max ? `Serves ${min}` : `Serves ${min}–${max}`),
    selected: (n: number) => `${n} ${n === 1 ? 'dish' : 'dishes'} selected`,
    estimate: 'Estimated total',
    toBooking: 'Continue to table booking',
    loading: 'Loading the menu…',
    error: 'The menu could not be loaded.',
    retry: 'Try again',

    bookingEyebrow: 'Table & Space Reservation',
    bookingTitle: 'Reserve a space for your occasion',
    bookingIntro:
      'Select your preferred date, arrival time, party size and seating zone. Our host team will call back to confirm your table and pre-ordered menu.',
    bookingNote:
      'Parties of 20+ guests or VIP private rooms require at least 24 hours advance notice.',
    largeGroupNotice: (guests: number, hours: number) =>
      `Parties of ${guests}+ guests must book at least ${hours} hours ahead. Please choose another date.`,
    date: 'Event date',
    time: 'Arrival time',
    lunchSession: (range: string) => `Lunch service (${range})`,
    dinnerSession: (range: string) => `Dinner service (${range})`,
    noSlots: 'No more online slots available for today. Please choose another date.',
    bookingWindow: (lastDate: string) => `Bookings are accepted up to ${lastDate}.`,
    closedDay: (date: string, reason: string) =>
      `The restaurant is closed on ${date}${reason ? ` (${reason})` : ''}. Please choose another date.`,
    weeklyOff: (isoDay: number) =>
      `The restaurant is closed every ${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][isoDay - 1]}, please pick another day.`,
    beyondWindow: (lastDate: string) =>
      `Bookings are only accepted up to ${lastDate}. Please choose an earlier date.`,
    guests: 'Party size',
    guestUnit: 'guests',
    fewer: 'One guest fewer',
    more: 'One guest more',
    area: 'Seating zone',
    noAreaPreference: 'No preference',
    noAreaHint: 'Reception will seat you in any zone with room.',
    areaFull: 'Full',
    areaTooSmall: 'Too small',
    areaTooSmallPicked: (capacity: number, guests: number) =>
      `This zone seats at most ${capacity} guests, not enough for ${guests}. Please pick another zone or "No preference".`,
    areaCapacity: (tables: number, seats: number) => `${tables} tables · up to ${seats} guests`,
    viewArea: 'View zone photos →',
    zoneViewTitle: 'Space',
    zoneViewHint:
      'Click a table to see it up close, or use the buttons to change the view. Tables follow the zone’s real table count.',
    zoneViewTable: (code: string | undefined, seats: number) =>
      `${code ? `Table ${code}` : 'Table'} · ${seats} seats`,
    zoneViewRotate: 'Auto-rotate',
    zoneViewTime: 'Time of day',
    zoneViewFull: 'Full screen',
    zoneViewExitFull: 'Exit full screen',
    zoneViewDay: '☀ Day',
    zoneViewNight: '☾ Evening',
    zoneViewClose: 'Close',
    zoneViewLoading: 'Building the 3D space…',
    zoneLoadOpening: 'Our crab is opening the zone…',
    zoneLoadSteps: {
      textures: 'Our crab is laying the floor and polishing the walnut…',
      furniture: 'Our crab is setting the tables as on the floor plan…',
      garden: 'Our crab is watering the plants and hanging the lights…',
      lights: 'Our crab is lighting the candles, almost there!',
    },
    zoneViewUnsupported: 'This browser cannot show 3D (WebGL).',
    areaFullPicked: 'This zone is full at the chosen time. Please pick another zone or time.',
    restaurantFull:
      'We are fully booked at this time for your party size. Please pick another time.',
    depositPolicy: (rate: number) =>
      `I have read and agree: the deposit (${rate}% of the pre-ordered dishes) is non-refundable, whether I cancel or do not show up.`,
    depositPolicyNeeded: 'Please accept the non-refundable deposit policy to continue.',
    depositNotice: (rate: number) =>
      `Pre-ordering requires a ${rate}% deposit on the dishes. Once our host team approves, a payOS payment link is emailed to you. The deposit is non-refundable.`,
    step1: 'Date, Time & Seating Zone',
    step2: 'Host Details & Pre-order Summary',
    name: 'Host full name',
    namePlaceholder: 'e.g. Alex Nguyen',
    phone: 'Phone number',
    phonePlaceholder: 'e.g. 0901 234 567',
    email: 'Email for our reply',
    emailNeeded: 'Please enter an email so the restaurant can reply about your booking.',
    emailPlaceholder: 'you@example.com',
    note: 'Special requests & notes',
    notePlaceholder: 'Allergies, high chair, birthday table setup, VAT invoice…',
    preorder: 'Pre-ordered menu',
    noPreorder: 'No dishes selected yet. You can order at the table or',
    pickDishes: 'choose dishes above',
    coverageGood: (min: number, max: number) =>
      `Current food portions comfortably cover around ${min}–${max} guests.`,
    coverageLow: (guests: number) =>
      `Current portions may be light for ${guests} guests — consider adding another sharing dish.`,
    estimatePerGuest: 'Estimated per guest',
    estimateNote: 'Estimate excludes service charges.',
    clearCart: 'Clear all dishes',
    submit: 'Confirm booking request',
    submitting: 'Sending request…',
    failed: 'Your request could not be sent. Please check your contact details and time slot.',
    requiredHint: 'Fields marked * are required.',

    doneBadge: 'Reservation Pass',
    doneTitle: 'Booking request received!',
    doneText: 'Your booking request has been sent to the restaurant.',
    doneReplyEmail: 'Reply by email to',
    doneReplyTime: 'Reply time',
    doneDeposit: 'Included in the email',
    doneDepositValue: (amount: string) => `QR code for the ${amount} deposit`,
    doneThanks: 'Thank you very much!',
    doneHotline: 'For any questions, please call our hotline',
    doneContactFallback: 'For any questions, please contact the restaurant',
    doneEmailFallback: 'For any questions, please email the restaurant:',
    replySoon: 'within about 30 minutes',
    replyBy: (time: string, date: string) => `by ${time} on ${date}`,
    bookingCodeLabel: 'Your Reservation Code',
    copyCode: 'Copy code',
    copiedCode: 'Copied!',
    doneContact: 'Reserved by',
    doneAgain: 'Make another reservation',
    draftRestored: 'We filled in the details you entered last time.',
    draftUnpaid:
      'Your last deposit payment did not go through. Your details are filled in again: press “Confirm booking request” to pay; the earlier unpaid booking will be cancelled.',
    draftKeptUntil: (until: string) => `They are kept on this device until ${until}.`,
    draftForget: 'Clear saved details',
    depositDropped:
      'The earlier booking was cancelled because no deposit arrived. Your details are kept; send the request again to pay.',
    onlineClosed:
      'Online reservations are temporarily paused. Please contact us directly via our hotline.',
    duplicateTitle: 'You already have a booking at this time',
    duplicateText:
      'This phone number already has a booking that overlaps the time you chose. One phone number can hold only one booking per time slot.',
    duplicateRule: 'One phone number can hold only one booking per time slot.',
    duplicateExisting: 'Your existing booking',
    duplicateTimeLabel: 'Time',
    duplicateDateLabel: 'Date',
    duplicateView: 'View or change my booking',
    duplicateBack: 'Pick another time',
    changeCodeTitle: 'Verify with a one-time code',
    changeCodeIntro: 'To protect your booking, we send a code to the email you booked with.',
    changeCodeLabel: '6-digit code',
    changeCodeSend: 'Get code',
    changeCodeSending: 'Sending…',
    changeCodeResend: (seconds: number) => `Resend in ${seconds}s`,
    changeCodeHint: 'Press “Get code”, then type the 6 digits from the email.',
    changeCodeCheckEmail: (email: string) =>
      `Check your email (${email}). The code is valid for 10 minutes.`,
    changeCodeChecking: 'Checking the code…',
    changeCodeFailed: 'We could not verify it. Please try again.',
    changeCodeBack: 'Back',
    editingBanner: (code: string) => `You are changing booking ${code}.`,
    editingPaidRule:
      'A paid booking can only change its time on the same day, guests, note, name and email.',
    editingConfirmedRule: 'Pre-ordered dishes of a confirmed booking cannot change.',
    editingCancel: 'Stop editing',
    editingSubmit: 'Save changes',
    editingSaving: 'Saving…',
    editingDoneTitle: 'Changes saved',
    editingDoneText: (code: string) =>
      `Booking ${code} is updated. The restaurant is notified and a confirmation email is on its way.`,
  },
} satisfies Record<Language, unknown>
