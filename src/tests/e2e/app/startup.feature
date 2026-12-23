Feature: Starting the installed app

  From the tap on its icon until the app is there, the installed app shows the Tusch "T" (#834).

  @REQ-834-1
  Scenario Outline: The first frame is the phone's launch picture
    Given my system asks for a <scheme> colour scheme on my phone
    When I open the installed app before any of its code has arrived
    Then I see only the Tusch "T", <look>, in the same place and size as in the launch picture
    And the status bar has the same colour

    Examples:
      | scheme | look                |
      | light  | black on white      |
      | dark   | white on near-black |

  @REQ-834-2
  Scenario: The first frame follows my choice in Settings
    Given my system asks for a light colour scheme on my phone
    And I chose "Dark" in the installed app's Settings
    When I open the installed app before any of its code has arrived
    Then I see only the Tusch "T", white on near-black, in the same place and size as in the launch picture
    And the status bar has the same colour

  @REQ-834-3
  Scenario Outline: The picture gives way when the app is ready
    When I open the installed app at <address> before any of its code has arrived
    And the code arrives
    Then <screen> shows, and the picture is gone

    Examples:
      | address          | screen       |
      | my library       | my library   |
      | an unknown page  | "Not found"  |

  @REQ-834-4
  Scenario Outline: A start that takes too long
    Given my browser asks for <language>
    When I open the installed app and its code never arrives
    Then at first there is no message
    And after 8 seconds I read "<message>", and "<button>" opens the app again

    Examples:
      | language | message                            | button   |
      | English  | This is taking longer than usual.  | Reload   |
      | Swedish  | Det här tar längre tid än vanligt. | Ladda om |

  @REQ-834-5
  Scenario: A screen reader hears that Tusch is opening
    When I open the installed app before any of its code has arrived
    Then a screen reader hears "Opening Tusch" once, and nothing of the picture

  @REQ-834-6
  Scenario: A browser tab shows no picture
    When I open Tusch in a browser tab before any of its code has arrived
    Then the page is empty

  @REQ-834-7
  Scenario Outline: iPhones and iPads get launch pictures
    When I add Tusch to the home screen of an iPhone or iPad
    Then there is a launch picture for every screen in the list, upright and on its side, light and dark
    And each <scheme> one has the Tusch "T" in the middle, as big as in the first frame

    Examples:
      | scheme |
      | light  |
      | dark   |

  @REQ-834-8
  Scenario: A slow network doesn't hold the app back
    Given I opened the installed app once
    When I open it again and the network doesn't answer
    Then my library shows after about a second

  @REQ-834-9
  Scenario: Launch pictures aren't stored for offline use
    Given I opened the installed app once
    Then no launch picture is stored with the app
