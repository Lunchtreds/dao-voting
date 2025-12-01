# wUSDC Wrap/Unwrap Guide

## Tổng quan

wUSDC là một confidential token (ERC7984) được wrap từ USDC trên Sepolia testnet. Contract này cho phép:
- **Wrap**: Chuyển USDC thông thường thành wUSDC (confidential/encrypted)
- **Unwrap**: Chuyển wUSDC về USDC thông thường

## Contract Addresses

- **wUSDC Contract**: `0x938A15Bb34Bc28f3a0c07a08b6a31F4FdB8c3310`
- **USDC Token**: `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` (6 decimals)

## Cách sử dụng

### 1. Wrap USDC → wUSDC

**Bước 1: Approve USDC**
- Nhập số lượng USDC cần approve (ví dụ: `10` = 10 USDC)
- Click "Approve"
- Chờ transaction confirm

**Bước 2: Wrap**
- Nhập số lượng USDC muốn wrap (ví dụ: `1` = 1 USDC, `0.5` = 0.5 USDC)
- Click "Wrap"
- Chờ transaction confirm
- wUSDC sẽ được mint vào ví của bạn (dưới dạng encrypted)

**Lưu ý:**
- USDC có 6 decimals, nên 1 USDC = 1,000,000 raw units
- Contract tự động xử lý decimals conversion
- Có thể nhập số thập phân (0.1, 0.5, etc.)

### 2. Unwrap wUSDC → USDC

**Quy trình 2 bước tự động:**

1. **Unwrap Request**: 
   - Nhập số lượng wUSDC muốn unwrap (ví dụ: `1` = 1 wUSDC)
   - Click "Unwrap"
   - Contract sẽ burn wUSDC và tạo unwrap request

2. **Finalize Unwrap** (tự động):
   - Sau khi unwrap request thành công, hệ thống tự động:
     - Đợi 2 giây để handle sẵn sàng
     - Public decrypt để lấy decryption proof
     - Gọi `finalizeUnwrap()` để nhận USDC về ví
   - USDC sẽ được transfer về ví của bạn

**Lưu ý:**
- Unwrap là quy trình 2 bước: `unwrap()` → `finalizeUnwrap()`
- Hệ thống tự động thực hiện cả 2 bước
- Có thể nhập số thập phân (0.1, 0.5, etc.)

### 3. Xem Balance

**USDC Balance:**
- Hiển thị số dư USDC trong ví (format: X.XXXXXX USDC)

**wUSDC Balance:**
- **Encrypted Balance Handle**: Handle của encrypted balance (bytes32)
- **Decrypted Balance**: Click "Decrypt Balance" để xem số dư thực tế
- Format: X.XXXXXX wUSDC

## Technical Details

### Decimals
- USDC: 6 decimals
- wUSDC: 6 decimals (vì rate = 1)
- Khi nhập trong UI: `1` = 1 token (đã tính decimals)
- Khi gửi vào contract: tự động convert sang raw units (1 * 10^6)

### Wrap Flow
```
User Input: 1 USDC
  ↓
Approve: 1,000,000 raw units
  ↓
Wrap: 1,000,000 raw units → 1,000,000 encrypted units (1 wUSDC)
```

### Unwrap Flow
```
User Input: 1 wUSDC
  ↓
Step 1 - Unwrap: 1,000,000 encrypted units → burn → create request
  ↓
Wait 2 seconds (for handle to be ready)
  ↓
Step 2 - Finalize: Public decrypt → verify → transfer 1,000,000 raw units USDC
```

### Functions

**Hook: `useWUSDC()`**
- `getUSDCBalance()`: Lấy USDC balance
- `getEncryptedBalance()`: Lấy encrypted balance handle
- `decryptBalance(handle)`: Decrypt balance để xem giá trị
- `getAllowance()`: Kiểm tra USDC allowance
- `approve(amount)`: Approve USDC cho contract
- `wrap(amount)`: Wrap USDC thành wUSDC
- `unwrap(amount)`: Tạo unwrap request (trả về burntAmount)
- `finalizeUnwrap(burntAmount)`: Finalize và nhận USDC về

**Utils: `fhevm.ts`**
- `createEncryptedInput64()`: Tạo encrypted input cho euint64 (dùng cho unwrap)
- `publicDecrypt(handle)`: Public decrypt để lấy decryption proof
- `reencrypt(handle)`: Re-encrypt để decrypt balance

## Component: WUSDCTest

Component test cung cấp UI để:
- Xem balances (USDC, allowance, encrypted wUSDC)
- Approve USDC
- Wrap USDC → wUSDC
- Unwrap wUSDC → USDC (tự động finalize)
- Decrypt và xem wUSDC balance

## Lưu ý quan trọng

1. **Approve trước khi Wrap**: Cần approve USDC cho contract trước khi wrap
2. **Unwrap là 2 bước**: Unwrap request → Finalize (tự động)
3. **Decimals**: Tất cả đã được xử lý tự động, chỉ cần nhập số thông thường
4. **Encrypted Balance**: wUSDC balance được mã hóa, cần decrypt để xem
5. **Network**: Chỉ hoạt động trên Sepolia testnet (FHEVM chỉ support Sepolia)

## Troubleshooting

**Lỗi "Insufficient allowance"**
- Cần approve USDC trước khi wrap
- Kiểm tra allowance trong UI

**Lỗi "execution reverted" khi unwrap**
- Đảm bảo có đủ wUSDC balance
- Kiểm tra network connection

**USDC không về ví sau unwrap**
- Kiểm tra xem finalize đã thành công chưa
- Có thể cần đợi thêm thời gian cho public decrypt

**Balance hiển thị 0**
- Click "Refresh" để reload balances
- Đảm bảo wallet đã connected

