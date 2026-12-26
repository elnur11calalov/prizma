package az.prizma.blockpuzzle;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import io.capawesome.capacitorjs.plugins.firebase.authentication.R;

/**
 * Klassik Google Sign-In-in yadda saxladığı hesabı unudur.
 *
 * @capacitor-firebase/authentication çıxış zamanı yalnız Credential Manager-i təmizləyir. Giriş ehtiyat yolla
 * (klassik Google Sign-In) olubsa, Google həmin hesabı yadda saxlayır və növbəti girişdə hesab seçimini
 * göstərmədən yenə onunla daxil edir. forget() bundan sonra hesab siyahısının açılmasını təmin edir.
 */
@CapacitorPlugin(name = "KubolandGoogle")
public class GoogleAccountPlugin extends Plugin {

    @PluginMethod
    public void forget(PluginCall call) {
        try {
            // Plagindəki ilə eyni seçimlər: Google sessiyanı bu seçimlərə görə tapır
            String clientId = getContext().getString(R.string.default_web_client_id);
            GoogleSignInOptions options = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(clientId)
                .requestServerAuthCode(clientId)
                .requestEmail()
                .build();
            GoogleSignIn.getClient(getActivity(), options).signOut().addOnCompleteListener((task) -> call.resolve());
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }
}
