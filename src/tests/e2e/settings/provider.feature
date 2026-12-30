Feature: The AI provider

  @REQ-60-1
  Scenario: Settings offers OpenAI and Google
    Given I have no API key saved
    When I go to Settings
    Then I see a "Provider" group with "OpenAI" and "Google", and "OpenAI" is chosen
    And the key hint names "platform.openai.com/api-keys"
    When I choose "Google" there
    Then the key hint names "aistudio.google.com/apikey"

  @REQ-60-2
  Scenario Outline: A Google key is stored only once Google accepts it
    Given I have no API key saved
    When I choose "Google" as the provider and save the key "<key>" <where>
    Then <result>

    Examples:
      | key            | where                  | result                                                                                                  |
      | AIza-new-key   | on Settings            | the key is saved in a cookie the page's scripts can't read, and "Google" is still chosen after a reload |
      | AIza-new-key   | in the welcome section | the key is saved in a cookie the page's scripts can't read                                              |
      | an invalid key | on Settings            | I see "Google didn't accept this key. Check it and try again." and no key is saved                      |

  @REQ-60-3
  Scenario: Choose Google's models
    Given I'm on Settings before saving an API key
    When I choose "Google" as the provider, save my Google key and save the models "gemini-luna" and "gemini-flare-image" in the dialog that opens
    Then the model pickers show "gemini-luna" and "gemini-flare-image", also after a reload
    And the pickers offer no OpenAI models

  @REQ-60-4
  Scenario: A Google key replaces an OpenAI key and its models
    Given I saved my OpenAI key and the models "gpt-6-luna" and "gpt-image-2.5-flare"
    When I choose "Google" as the provider and save my Google key on Settings
    Then the models dialog opens with Google's models
    When I close the models dialog with "Later"
    Then the model pickers show no chosen model yet

  @REQ-60-5
  Scenario: Make a comic with Google
    Given I saved my Google key and the models "gemini-luna" and "gemini-flare-image"
    When I make a comic from the article "https://example.com/article"
    And I select its cover and press "Draw"
    Then the comic is made as usual, and its cover picture is drawn

  @REQ-60-6
  Scenario Outline: Errors name the provider
    Given I saved my Google key and the models "gemini-luna" and "gemini-flare-image"
    When making a comic from "<marker>" fails
    Then the activity card says "<message>", never raw JSON or "Internal Error"

    Examples:
      | marker                | message                                  |
      | mock-error:permission | Google didn't allow this key to do that. |
      | mock-error:upstream   | Google couldn't answer just now.         |
      | mock-error:refused    | Google's safety rules stopped this.      |
