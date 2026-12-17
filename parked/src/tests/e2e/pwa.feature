Feature: Installed app

  @REQ-479-5
  Scenario: The status bar follows my theme choice
    Given my system asks for a light colour scheme
    And I open my library
    When I choose "Dark" from the "Theme" menu in the header
    Then the browser's bar turns the header's navy right away

  @REQ-479-6
  Scenario: Nothing hides under the notch
    Given I installed Tusch on a phone with a notch
    When I open my library, a comic, a panel and the reader, upright and on its side
    Then the header, the page and the reader's controls stay clear of the notch and the rounded corners
    And the page background still fills the screen behind them

  @REQ-479-7
  Scenario: Nothing hides under the home bar
    Given I installed Tusch on a phone with a home bar
    When I open a panel and the create page
    Then "Prev", "Next" and "Create comic" at the bottom stay clear of the home bar

  @REQ-479-8
  Scenario: Dialogs and the phone menu stay clear of the notch and the home bar
    Given I installed Tusch on a phone with a notch and a home bar
    When I open the phone menu and the add-panel dialog
    Then all their content and buttons stay clear of both

  @REQ-603-1
  Scenario Outline: The bottom bar reaches the bottom of the screen
    Given I installed Tusch on a phone with a home bar
    When I open <page>, upright and on its side, and scroll so content passes under the bar at the bottom
    Then the bar's background fills the screen down to its bottom edge, with no page content showing below it
    And <buttons> stay clear of the home bar

    Examples:
      | page                                                                               | buttons                     |
      | the second panel of a comic I made from the article "https://example.com/article" | "Prev" and "Next"           |
      | the create page                                                                    | "Cancel" and "Create comic" |

  @REQ-93-1
  Scenario Outline: The app has a web app manifest and icons
    When I look at <page>
    Then it links a web app manifest and a theme colour
    And the manifest names the app "Tusch", opens standalone at "/", and its 192 px, 512 px, maskable and SVG icons are images

    Examples:
      | page           |
      | a comic's page |

  @REQ-93-2
  Scenario Outline: The app opens offline after one online visit
    Given I made a comic with images and visited Tusch once with its service worker
    When I go offline and open <page>
    Then <shows>

    Examples:
      | page            | shows                          |
      | my library      | its card shows                 |
      | its comic page  | its title shows                |
      | its first panel | its image shows                |
      | its viewer      | its title and an image show    |

  @REQ-93-3
  Scenario Outline: The service worker leaves other requests to the network
    Given I made a comic with images and visited its first panel with the service worker
    When <request>
    Then <answer>

    Examples:
      | request                                                                                         | answer                                                    |
      | I go offline and press "Generate new image"                                                     | the image fails with "Try again", and the comic is unchanged |
      | the network answers the image request with the error "mocked by the network" and I press "Generate new image" | the failure shows "mocked by the network"         |
      | the network answers Settings with a page "mocked settings" and I go to Settings                  | I see "mocked settings"                                   |
