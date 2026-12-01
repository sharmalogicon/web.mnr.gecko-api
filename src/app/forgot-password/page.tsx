/** /forgot-password: staff passwords are reset by an administrator (owner decision 1). */

import Link from "next/link";
import { Wrench } from "lucide-react";
import { Icon } from "@/components/ui/Icon";

import styles from "./page.module.css";

export default function ForgotPasswordPage() {
  return (
    <div className={styles.root}>
      <div className={styles.wrap}>
        <div className={styles.brand}>
          <Wrench size={32} className={styles.brandIcon} />
          <span className={styles.brandName}>Gecko M&amp;R</span>
        </div>

        <div className="gecko-card">
          <div className={styles.cardInner}>
            <div className={styles.head}>
              <h1 className={styles.headTitle}>Forgot password?</h1>
              <p className={styles.headSubtitle}>Ask your administrator to reset your password.</p>
            </div>
            <div className="mt-8 text-center">
              <Link href="/login" className={styles.backLink}>
                <Icon name="arrowLeft" size={16} />
                Back to login
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
