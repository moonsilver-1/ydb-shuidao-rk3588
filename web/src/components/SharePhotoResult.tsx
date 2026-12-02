import { useState } from 'react';
import { Button, Input, Modal, Space, message } from 'antd';

import { sharePhotoResult } from '@/api/services';

export default function SharePhotoResult({ id }: { id: string }) {
  const [wechat, setWechat] = useState(false);
  const [token, setToken] = useState('');
  const [pending, setPending] = useState<'phone' | 'wechat'>();
  function close() { setWechat(false); setToken(''); }
  async function send(channel: 'phone' | 'wechat') {
    if (pending) return;
    setPending(channel);
    try {
      await sharePhotoResult(id, channel, token);
      if (channel === 'wechat') close();
      message.success(channel === 'phone' ? '结果已发布到手机接收页' : '微信推送平台已受理');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '无法连接发送服务');
    } finally { setPending(undefined); }
  }
  return <div style={{ marginBottom: 14 }}>
    <Space wrap>
      <Button loading={pending === 'phone'} disabled={!!pending} onClick={() => send('phone')}>发送到手机</Button>
      <Button disabled={!!pending} onClick={() => {
        if (window.isSecureContext) setWechat(true);
        else message.info('请在电脑 localhost 或 HTTPS 页面填写微信推送令牌');
      }}>发送到微信</Button>
    </Space>
    <Modal title="发送到微信" open={wechat} okText="发送" cancelText="取消" onCancel={close}
      confirmLoading={pending === 'wechat'} okButtonProps={{ disabled: !token.trim() }} onOk={() => send('wechat')}>
      <p>使用已绑定微信的 PushPlus 令牌，将这张照片的文件名和分类结果发到自己的微信。</p>
      <Input.Password aria-label="PushPlus 令牌" autoComplete="off" placeholder="PushPlus 令牌"
        value={token} onChange={e => setToken(e.target.value)} />
      <p><a href="https://www.pushplus.plus/push1.html" target="_blank" rel="noreferrer">前往 PushPlus 绑定微信</a></p>
    </Modal>
  </div>;
}
