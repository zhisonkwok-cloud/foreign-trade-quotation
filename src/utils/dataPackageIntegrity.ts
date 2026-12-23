import type { BusinessDataPackage } from './dataPackages';

const payloadWithoutIntegrity = (data: BusinessDataPackage) => {
  const { integrity: _integrity, ...payload } = data;
  return payload;
};

const sha256 = async (value: string) => {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash)).map((item) => item.toString(16).padStart(2, '0')).join('');
};

export const addBusinessDataIntegrity = async (data: BusinessDataPackage): Promise<BusinessDataPackage> => ({
  ...payloadWithoutIntegrity(data),
  integrity: {
    algorithm: 'SHA-256',
    hash: await sha256(JSON.stringify(payloadWithoutIntegrity(data))),
  },
});

export const verifyBusinessDataIntegrity = async (data: BusinessDataPackage) => {
  if (!data.integrity) return;
  if (data.integrity.algorithm !== 'SHA-256') throw new Error('完整数据包的校验算法不受支持。');
  const actualHash = await sha256(JSON.stringify(payloadWithoutIntegrity(data)));
  if (actualHash !== data.integrity.hash) {
    throw new Error('完整数据包校验未通过，文件可能不完整或已被修改；为保护当前数据，未执行导入。');
  }
};
