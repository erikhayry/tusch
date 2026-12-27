Feature: A new key where the failure shows

  @REQ-1056-1
  Scenario Outline: The failure has a field for a new key, named for my provider
    Given I made a comic from the article "https://example.com/article"
    And I saved my <provider> key and models, and <provider> no longer accepts the key
    When I draw panel 1
    Then the failure has a field "New <provider> key" and a "Save key and try again" button

    Examples:
      | provider |
      | OpenAI   |
      | Google   |

  @REQ-1056-2
  Scenario: A key that is accepted tries the action again at once
    Given panel 1's drawing failed because OpenAI didn't accept my key
    When I type a new key and press "Save key and try again"
    Then panel 1 is drawn, with no visit to Settings, and Settings says a key is saved

  @REQ-1056-3
  Scenario Outline: A key that can't be saved says so under the field
    Given panel 1's drawing failed because OpenAI didn't accept my key
    When I type <key> and press "Save key and try again"
    Then "<message>" shows under the field with focus in it, and nothing is drawn

    Examples:
      | key            | message                                                |
      | an invalid key | OpenAI didn't accept this key. Check it and try again. |
      | no key         | Enter your API key.                                    |

  @REQ-1056-4
  Scenario Outline: Every AI action's failure has the field
    Given OpenAI no longer accepts my key
    When <action> fails
    Then the failure has a field "New OpenAI key" and a "Save key and try again" button

    Examples:
      | action                              |
      | making a new comic                  |
      | adding a panel                      |
      | asking for other ways to say a text |
      | fixing a character's crop           |
      | making a custom style               |

  @REQ-1056-5
  Scenario: Another failure has no key field
    Given I made a comic from the article "https://example.com/article"
    When panel 1's drawing fails because of a rate limit
    Then the failure has "Try again" and no field for a key

  @REQ-1056-6
  Scenario: An accepted key with no models chosen points to Settings
    Given panel 1's drawing failed because OpenAI didn't accept my key, and no models are chosen
    When I type a new key and press "Save key and try again"
    Then the failure says "The key is saved. Choose your models in Settings to go on." with a link to Settings, and nothing is drawn
