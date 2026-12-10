// Catch missing accents in domain phrases without rejecting valid ASCII names/model IDs.
const unaccented=/\b(?:ho so|dang ky|du lieu|thong tin|dien thoai|de xuat|bo sung|ra soat|cap nhat|lien he|chua co|so luong|theo to|khong co|gioi tinh|tong quan|phan bo|cho duyet|da duyet|can kiem tra|nen kiem tra|tiep theo|uu tien|huynh de|thieu nhi|thanh nien|dao trang|phan tich|ket qua|moi nhat|hien tai|can xu ly|quyen truy cap|khong the)\b/i;
export function vietnameseText(text){
 const value=text.normalize('NFC');
 if(unaccented.test(value))throw Object.assign(new Error('AI trả lời chưa đúng tiếng Việt có dấu. Vui lòng gửi lại câu hỏi.'),{status:502,code:'AI_LANGUAGE'});
 return value;
}
