package az.prizma.blockpuzzle;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GoogleAccountPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
